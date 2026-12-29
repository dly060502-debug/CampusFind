from enum import Enum


class Role(str, Enum):
    STUDENT = "student"
    ADMIN = "admin"


class ItemType(str, Enum):
    LOST = "LOST"
    FOUND = "FOUND"


class ItemStatus(str, Enum):
    PENDING = "PENDING"
    ACTIVE = "ACTIVE"
    RESOLVED = "RESOLVED"
    EXPIRED = "EXPIRED"
    REJECTED = "REJECTED"


class EmbeddingStatus(str, Enum):
    PENDING = "pending"
    READY = "ready"
    FAILED = "failed"


class ClaimStatus(str, Enum):
    PENDING = "PENDING"
    VERIFIED = "VERIFIED"
    REJECTED = "REJECTED"
    LOCKED = "LOCKED"


class ClaimCodeStatus(str, Enum):
    ISSUED = "ISSUED"
    USED = "USED"
    EXPIRED = "EXPIRED"


class QueryType(str, Enum):
    TEXT = "TEXT"
    IMAGE = "IMAGE"


class MessageType(str, Enum):
    CLAIM_VERIFIED = "CLAIM_VERIFIED"
    CLAIM_CODE = "CLAIM_CODE"
    ITEM_RESOLVED = "ITEM_RESOLVED"
    REVIEW = "REVIEW"
    SYSTEM = "SYSTEM"


class ReportStatus(str, Enum):
    OPEN = "OPEN"
    RESOLVED = "RESOLVED"
