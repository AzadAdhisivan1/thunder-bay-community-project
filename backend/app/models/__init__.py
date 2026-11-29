# Import every model here so Alembic and the tests see all tables.
from app.models.category import Category
from app.models.service import Service
from app.models.user import ROLES, USER_TYPES, Favourite, SearchHistory, User, user_categories

__all__ = [
    "Category", "Service", "User", "Favourite", "SearchHistory", "user_categories", "ROLES", "USER_TYPES",
]
