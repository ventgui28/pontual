from pydantic import JsonValue

Record = dict[str, JsonValue]


def moved(record: Record, milliseconds: int) -> Record:
    return record | {"timestamp": int(str(record["timestamp"])) + milliseconds}
