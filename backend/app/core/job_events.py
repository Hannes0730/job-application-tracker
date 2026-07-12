import asyncio
import json
import threading
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class JobEventSubscriber:
    loop: asyncio.AbstractEventLoop
    queue: asyncio.Queue[str]


_subscribers: set[JobEventSubscriber] = set()
_subscribers_lock = threading.Lock()


async def subscribe_job_events() -> AsyncIterator[str]:
    subscriber = JobEventSubscriber(loop=asyncio.get_running_loop(), queue=asyncio.Queue(maxsize=20))

    with _subscribers_lock:
        _subscribers.add(subscriber)

    try:
        while True:
            try:
                message = await asyncio.wait_for(subscriber.queue.get(), timeout=25)
                yield f"event: jobs.changed\ndata: {message}\n\n"
            except asyncio.TimeoutError:
                yield ": keepalive\n\n"
    finally:
        with _subscribers_lock:
            _subscribers.discard(subscriber)


def publish_job_event(event_type: str, payload: dict[str, Any]) -> None:
    message = json.dumps(
        {
            "type": event_type,
            "payload": payload,
        },
        default=str,
        separators=(",", ":"),
    )

    with _subscribers_lock:
        subscribers = list(_subscribers)

    for subscriber in subscribers:
        subscriber.loop.call_soon_threadsafe(enqueue_event, subscriber, message)


def enqueue_event(subscriber: JobEventSubscriber, message: str) -> None:
    if subscriber.queue.full():
        try:
            subscriber.queue.get_nowait()
        except asyncio.QueueEmpty:
            pass

    subscriber.queue.put_nowait(message)
