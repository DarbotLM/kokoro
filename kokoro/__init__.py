__version__ = '0.9.4'

from loguru import logger

# Applications can enable this namespace without replacing their log handlers.
logger.disable("kokoro")

from .model import KModel
from .pipeline import KPipeline
