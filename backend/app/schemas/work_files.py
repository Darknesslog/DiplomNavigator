from datetime import datetime

from pydantic import BaseModel, ConfigDict


class WorkFileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    original_name: str
    size_bytes: int
    created_at: datetime
