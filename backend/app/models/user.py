"""Accounts and personalisation (US-09, US-11, US-12, US-13).

Owner: Azad (tables and migration 0003). Endpoints that use these tables are listed in
docs/api.md with their owners.
"""

from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean, CheckConstraint, Column, DateTime, Float, ForeignKey, Index, Integer, String, Table, Text, func, true,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base

if TYPE_CHECKING:
    from app.models.category import Category
    from app.models.service import Service

ROLES = ("user", "admin")
# Who the user is looking for services as (US-12). Ranking (US-08) and recommendations
# (US-13) use it to prefer services whose eligibility fits.
USER_TYPES = ("general", "student", "senior", "youth", "newcomer", "family")

# Categories a user picked in their preferences (US-12).
user_categories = Table(
    "user_categories",
    Base.metadata,
    Column("user_id", ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("category_id", ForeignKey("categories.id", ondelete="CASCADE"), primary_key=True),
)


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('user', 'admin')", name="ck_users_role"),
        CheckConstraint(
            "max_distance_km IS NULL OR (max_distance_km > 0 AND max_distance_km <= 100)",
            name="ck_users_max_distance",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)  # stored lower-case
    password_hash: Mapped[str] = mapped_column(String(100))  # bcrypt, never the password
    role: Mapped[str] = mapped_column(String(20), default="user", server_default="user")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    # Bumped on logout and deactivation, so every token issued before stops working (NFR-03).
    token_version: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    # Preferences (US-12)
    user_type: Mapped[str | None] = mapped_column(String(30))
    max_distance_km: Mapped[float | None] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    categories: Mapped[list["Category"]] = relationship(secondary=user_categories, order_by="Category.name")
    favourites: Mapped[list["Favourite"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    searches: Mapped[list["SearchHistory"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )

    @property
    def is_admin(self) -> bool:
        return self.role == "admin"


class Favourite(Base):
    """A service the user saved (US-11). Removed automatically with the user or the service."""

    __tablename__ = "favourites"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    service_id: Mapped[int] = mapped_column(ForeignKey("services.id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    user: Mapped[User] = relationship(back_populates="favourites")
    service: Mapped["Service"] = relationship()


class SearchHistory(Base):
    """One search by a logged-in user (input for US-13 recommendations)."""

    __tablename__ = "search_history"
    __table_args__ = (Index("ix_search_history_user_created", "user_id", "created_at"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    query: Mapped[str] = mapped_column(Text)
    # The category the search was about, if one was detected (US-07); kept if the category goes.
    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    user: Mapped[User] = relationship(back_populates="searches")
    category: Mapped["Category | None"] = relationship()
