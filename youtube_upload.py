#!/usr/bin/env python3
"""Upload a video to YouTube as a Short using the stored OAuth token.

Usage:
    python youtube_upload.py VIDEO.mp4 \
        --title "Did you know..." \
        --description "..." \
        --tags "animals,nature,shorts" \
        --privacy public

Requires token.json (created by youtube_authorize.py) in the same folder.
Re-run youtube_authorize.py if the token has expired (7-day limit while the
OAuth app is in Testing mode).
"""
import argparse
import json
import os
import sys

from google.auth.exceptions import RefreshError
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload
from googleapiclient.errors import HttpError

SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.readonly",
]
TOKEN_FILE = "token.json"


class UploadUnclear(Exception):
    """The connection failed mid-upload, so the video may or may not exist."""


def get_service():
    if not os.path.exists(TOKEN_FILE):
        raise SystemExit(
            f"Missing {TOKEN_FILE}. Run: python youtube_authorize.py"
        )
    creds = Credentials.from_authorized_user_file(TOKEN_FILE, SCOPES)
    if creds.expired and creds.refresh_token:
        creds.refresh(Request())
        with open(TOKEN_FILE, "w", encoding="utf-8") as f:
            f.write(creds.to_json())
    if not creds.valid:
        raise SystemExit(
            "Stored credentials are invalid/expired. Re-run: "
            "python youtube_authorize.py"
        )
    return build("youtube", "v3", credentials=creds)


def reason_for(error):
    """Why YouTube said no, in words that are safe for a public log (no names, titles or ids)."""
    if isinstance(error, RefreshError):
        detail = error.args[1] if len(error.args) > 1 and isinstance(error.args[1], dict) else {}
        return f"sign-in expired or revoked ({detail.get('error', 'refresh failed')})"
    if isinstance(error, HttpError):
        try:
            reason = json.loads(error.content)["error"]["errors"][0]["reason"]
        except (ValueError, KeyError, IndexError, TypeError):
            reason = "unknown reason"
        return f"HTTP {error.resp.status} {reason}"
    return type(error).__name__


def check_sign_in():
    """Refresh the stored sign-in without touching the channel."""
    try:
        get_service()
    except (RefreshError, SystemExit) as e:
        print(f"REASON: {reason_for(e) if isinstance(e, RefreshError) else 'sign-in missing or invalid'}")
        return 1
    print("REASON: sign-in works")
    return 0


def upload(args):
    youtube = get_service()

    vstatus = {
        "privacyStatus": args.privacy,
        "selfDeclaredMadeForKids": False,
    }
    # Scheduled publish: YouTube itself flips the video public at publish_at.
    # The video must be uploaded private until that moment.
    if args.publish_at:
        vstatus["privacyStatus"] = "private"
        vstatus["publishAt"] = args.publish_at
    body = {
        "snippet": {
            # YouTube rejects "<" and ">" (invalidTitle/invalidDescription);
            # photographer credits like "Lusynda <3" stalled the queue.
            "title": args.title.replace("<", "").replace(">", ""),
            "description": args.description.replace("<", "").replace(">", ""),
            "tags": [t.strip() for t in args.tags.split(",") if t.strip()],
            "categoryId": args.category,
        },
        "status": vstatus,
    }

    media = MediaFileUpload(args.video, chunksize=-1, resumable=True,
                            mimetype="video/*")
    request = youtube.videos().insert(
        part="snippet,status", body=body, media_body=media
    )

    print(f"Uploading {args.video} ...")
    response = None
    while response is None:
        try:
            # retries resume the same upload session, so they cannot create a second video
            status, response = request.next_chunk(num_retries=3)
        except HttpError as e:
            if e.resp.status < 500:
                raise  # YouTube refused it: no video was created
            raise UploadUnclear(str(e)) from e
        except Exception as e:  # noqa: BLE001
            raise UploadUnclear(str(e)) from e
        if status:
            print(f"  {int(status.progress() * 100)}%")

    video_id = response["id"]
    print(f"Done. https://youtu.be/{video_id}")
    return video_id


def main():
    if sys.argv[1:] == ["--check"]:
        sys.exit(check_sign_in())
    p = argparse.ArgumentParser(description="Upload a video to YouTube.")
    p.add_argument("video", help="Path to the .mp4 file")
    p.add_argument("--title", required=True)
    p.add_argument("--description", default="")
    p.add_argument("--tags", default="shorts")
    p.add_argument("--privacy", default="public",
                   choices=["public", "unlisted", "private"])
    p.add_argument("--category", default="22",
                   help="YouTube category id (22 = People & Blogs)")
    p.add_argument("--publish-at", default="",
                   help="RFC3339 UTC time (e.g. 2026-07-16T14:30:00Z) to auto-"
                        "publish; uploads private until then.")
    args = p.parse_args()

    if not os.path.exists(args.video):
        print(f"Video not found: {args.video}", file=sys.stderr)
        sys.exit(1)

    try:
        upload(args)
    except (HttpError, RefreshError) as e:
        print(f"REASON: {reason_for(e)}")
        print(f"YouTube API error: {e}", file=sys.stderr)
        sys.exit(1)
    except UploadUnclear as e:
        print(f"REASON: {reason_for(e.__cause__)}, upload may have gone through")
        print(f"Upload result unknown: {e}", file=sys.stderr)
        sys.exit(3)


if __name__ == "__main__":
    main()
