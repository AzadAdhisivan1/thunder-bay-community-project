from datetime import datetime, timezone

import pytest


@pytest.fixture
def admin(make_user, auth_headers):
    user = make_user(email='admin@example.com', role='admin')
    return user, auth_headers(user)


@pytest.mark.parametrize('method,path', [('GET','/api/admin/users'), ('PATCH','/api/admin/users/999')])
@pytest.mark.parametrize('role,status', [(None,401), ('user',403)])
def test_every_user_admin_route_protected(client, make_user, auth_headers, method, path, role, status):
    headers = auth_headers(make_user()) if role else {}
    assert client.request(method, path, headers=headers, json={'is_active': False}).status_code == status


def test_lists_users_newest_first_without_passwords(client, make_user, admin):
    make_user(email='old@example.com', created_at=datetime(2020,1,1,tzinfo=timezone.utc))
    newest = make_user(email='new@example.com', created_at=datetime(2030,1,1,tzinfo=timezone.utc))
    response = client.get('/api/admin/users', headers=admin[1])
    assert response.status_code == 200
    data = response.json()
    assert len(data) == 3 and data[0]['id'] == newest.id and data[-1]['email'] == 'old@example.com'
    for item in data:
        assert set(item) == {'id','email','role','is_active','created_at'}


def test_deactivation_ends_every_session_and_reactivation_requires_new_login(client, make_user, auth_headers, admin):
    user = make_user()
    old_token = auth_headers(user)
    assert client.get('/api/me', headers=old_token).status_code == 200
    response = client.patch(f'/api/admin/users/{user.id}', headers=admin[1], json={'is_active':False})
    assert response.status_code == 200 and response.json()['is_active'] is False
    assert 'password_hash' not in response.json()
    assert client.get('/api/me', headers=old_token).status_code == 401
    credentials = {'email':user.email, 'password':'correct-horse-1'}
    assert client.post('/api/auth/login', json=credentials).status_code == 403
    assert client.patch(f'/api/admin/users/{user.id}', headers=admin[1], json={'is_active':True}).status_code == 200
    assert client.get('/api/me', headers=old_token).status_code == 401
    login = client.post('/api/auth/login', json=credentials)
    assert login.status_code == 200
    assert client.get('/api/me', headers={'Authorization':f"Bearer {login.json()['access_token']}"}).status_code == 200


def test_self_deactivation_blocked_without_losing_session(client, admin):
    user, headers = admin
    response = client.patch(f'/api/admin/users/{user.id}', headers=headers, json={'is_active':False})
    assert response.status_code == 409
    assert response.json()['detail'] == "You can't deactivate your own account"
    assert client.get('/api/admin/users', headers=headers).status_code == 200


def test_unknown_user(client, admin):
    assert client.patch('/api/admin/users/999', headers=admin[1], json={'is_active':False}).status_code == 404


@pytest.mark.parametrize('body', [{}, {'is_active':'false'}, {'is_active':None}, {'is_active':1}, {'is_active':False,'role':'admin'}])
def test_strict_status_body(client, admin, body):
    assert client.patch('/api/admin/users/999', headers=admin[1], json=body).status_code == 422
