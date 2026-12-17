"""Placeholder adapter for a future Cloudflare R2 implementation.

This is intentionally provider-neutral at the Flask boundary. Implementing
R2 here requires boto3/S3-compatible credentials or a Cloudflare-specific SDK
and must not be enabled until those credentials are configured.
"""


class R2PhotoStorage:
    def __init__(self, *args, **kwargs):
        raise RuntimeError(
            "R2PhotoStorage is not configured. "
            "Keep STORAGE_BACKEND=local or add R2 credentials and implementation."
        )
