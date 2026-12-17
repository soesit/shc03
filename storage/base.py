"""Storage interface shared by Flask and provider-specific adapters."""

from abc import ABC, abstractmethod


class PhotoStorage(ABC):
    @abstractmethod
    def list_photos(self):
        """Return photo metadata in newest-first order."""

    @abstractmethod
    def save_photo(self, photo, file_bytes):
        """Save one uploaded file and metadata; return the public photo record."""

