"""Hypothesis profile configuration: fast locally (dev), thorough on CI."""

import os

from hypothesis import settings

settings.register_profile("dev", max_examples=20)
settings.register_profile("ci", max_examples=200)
settings.load_profile("ci" if os.getenv("CI") else "dev")
