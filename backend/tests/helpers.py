from pathlib import Path

from pydantic import JsonValue

Record = dict[str, JsonValue]
FIXTURES = Path(__file__).resolve().parent / "fixtures"


def moved(record: Record, milliseconds: int) -> Record:
    return record | {"timestamp": int(str(record["timestamp"])) + milliseconds}
