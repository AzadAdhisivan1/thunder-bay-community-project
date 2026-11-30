from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from app.crud.admin import is_stale, stale_cutoff
from app.models import Category, Favourite

BODY = {'name': 'Demo food bank', 'category_slug': 'food', 'address': '1 Test St',
        'latitude': 48.38, 'longitude': -89.24}
ROUTES = [('GET', '/api/admin/categories'), ('GET', '/api/admin/services'),
          ('POST', '/api/admin/services'), ('PUT', '/api/admin/services/999'),
          ('DELETE', '/api/admin/services/999')]


@pytest.mark.parametrize('method,url', ROUTES)
@pytest.mark.parametrize('role,status', [(None, 401), ('user', 403)])
def test_every_admin_listing_route_protected(client, make_user, auth_headers, method, url, role, status):
    headers = auth_headers(make_user()) if role else {}
    assert client.request(method, url, json=BODY, headers=headers).status_code == status


@pytest.fixture
def headers(make_user, auth_headers):
    return auth_headers(make_user(role='admin'))


def test_admin_categories_include_empty(client, db_session, headers):
    db_session.add(Category(name='Food', slug='food')); db_session.commit()
    assert client.get('/api/categories').json() == []
    response = client.get('/api/admin/categories', headers=headers)
    assert response.status_code == 200 and response.json()[0]['slug'] == 'food'


def test_add_appears_in_search_and_uses_chosen_category(client, db_session, headers):
    db_session.add_all([Category(name='Food', slug='food'), Category(name='Shelter', slug='shelter')])
    db_session.commit()
    response = client.post('/api/admin/services', headers=headers, json={**BODY, 'category_slug': 'shelter'})
    assert response.status_code == 201
    data = response.json()
    assert data['category']['slug'] == 'shelter'  # saved choice, regardless of name/classifier hint
    assert data['phone'] is None
    assert client.get('/api/search?q=Demo%20food').json()[0]['id'] == data['id']


def test_edit_refreshes_hours_timestamp_and_category(client, make_service, db_session, headers):
    old = datetime(2020, 1, 1, tzinfo=timezone.utc)
    service = make_service(last_updated=old, hours='Old hours')
    db_session.add(Category(name='Shelter', slug='shelter')); db_session.commit()
    response = client.put(f'/api/admin/services/{service.id}', headers=headers,
                          json={**BODY, 'hours': 'Monday 9–5', 'category_slug': 'shelter'})
    assert response.status_code == 200
    data = response.json()
    assert data['hours'] == 'Monday 9–5' and data['category']['slug'] == 'shelter'
    assert datetime.fromisoformat(data['last_updated']).replace(tzinfo=timezone.utc) > old
    assert client.get('/api/admin/services', headers=headers).json()[0]['is_stale'] is False


def test_stale_six_calendar_months_and_order(client, make_service, headers):
    make_service(name='A fresh', last_updated=datetime.now(timezone.utc))
    stale = make_service(name='Z stale', last_updated=stale_cutoff()-timedelta(days=1))
    response = client.get('/api/admin/services', headers=headers)
    assert response.status_code == 200
    assert [(s['id'], s['is_stale']) for s in response.json()][0] == (stale.id, True)
    assert response.json()[1]['is_stale'] is False


def test_calendar_cutoff_clamps_month_end_and_handles_boundary(make_service):
    cutoff = stale_cutoff(datetime(2026, 8, 31, 12, tzinfo=timezone.utc))
    assert cutoff == datetime(2026, 2, 28, 12, tzinfo=timezone.utc)
    service = make_service(last_updated=cutoff)
    assert not is_stale(service, cutoff)
    service.last_updated = cutoff.replace(tzinfo=None)-timedelta(microseconds=1)
    assert is_stale(service, cutoff)


def test_delete_removes_favourites_and_search_result(client, make_service, make_user, db_session, headers):
    service = make_service()
    user = make_user(email='saved@example.com')
    db_session.add(Favourite(user_id=user.id, service_id=service.id)); db_session.commit()
    assert client.delete(f'/api/admin/services/{service.id}', headers=headers).status_code == 204
    assert db_session.scalar(select(Favourite)) is None
    assert client.get(f'/api/services/{service.id}').status_code == 404


@pytest.mark.parametrize('method', ['PUT', 'DELETE'])
def test_missing_listing_404(client, headers, method):
    assert client.request(method, '/api/admin/services/999', headers=headers, json=BODY).status_code == 404


@pytest.mark.parametrize('method', ['POST', 'PUT'])
def test_duplicate_conflict_and_transaction_recovery(client, make_service, headers, method):
    first = make_service(name=BODY['name'], address=BODY['address'])
    other = make_service(name='Other')
    url = '/api/admin/services' + (f'/{other.id}' if method == 'PUT' else '')
    assert client.request(method, url, headers=headers, json=BODY).status_code == 409
    assert client.get(f'/api/services/{first.id}').json()['name'] == BODY['name']
    assert client.request(method, url, headers=headers, json={**BODY, 'name': 'Unique'}).status_code in (200,201)


def test_unknown_category(client, headers):
    assert client.post('/api/admin/services', headers=headers, json=BODY).status_code == 422


@pytest.mark.parametrize('change', [
    {'name': '  '}, {'address': ''}, {'latitude': 91}, {'longitude': -181},
    {'phone': 'x'*51}, {'website': 'javascript:alert(1)'}, {'website': 'not a url'},
    {'is_stale': False}, {'last_updated': '2026-01-01'},
])
def test_invalid_fields(client, headers, change):
    assert client.post('/api/admin/services', headers=headers, json={**BODY, **change}).status_code == 422


def test_empty_admin_list(client, headers):
    assert client.get('/api/admin/services', headers=headers).json() == []
