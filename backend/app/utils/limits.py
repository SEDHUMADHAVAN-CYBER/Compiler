"""Safety limits and timeout execution helpers for compiler requests."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from typing import Callable, TypeVar

MAX_SOURCE_LENGTH = 50_000
COMPILATION_TIMEOUT_SECONDS = 3.0

T = TypeVar("T")


class CompilationTimeoutError(Exception):
    """Raised when a compilation request exceeds the configured execution timeout."""


def run_with_timeout(fn: Callable[..., T], *args, timeout_seconds: float = COMPILATION_TIMEOUT_SECONDS) -> T:
    with ThreadPoolExecutor(max_workers=1) as executor:
        future = executor.submit(fn, *args)
        try:
            return future.result(timeout=timeout_seconds)
        except FuturesTimeoutError as exc:
            raise CompilationTimeoutError(
                f"Compilation timed out after {timeout_seconds:.1f} seconds."
            ) from exc
