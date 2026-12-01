import pytest

from app.crud import smart_search
from app.crud.users import recent_searches
from app.nlp.parser import parse


@pytest.mark.parametrize('text,category,user_type', [
    ("I'm a student and I need food", 'food', 'student'),
    ('somewhere to sleep tonight', 'shelter', None),
    ('Hungry, need groceries', 'food', None),
    ('a doctor or clinic for seniors', 'health', 'senior'),
    ('job and resume help', 'employment', None),
    ('mental health counselling for youth', 'mental-health', 'youth'),
    ('immigration help for a newcomer', 'newcomers', 'newcomer'),
    ('library books for my family', 'library', 'family'),
    ('legal lawyer', 'legal', None), ('recycle waste', 'recycling', None),
    ('community recreation', 'community', None),
    ('I’m a student', None, 'student'), ('the and please', None, None),
    ('bedrock foodstuff', None, None),
])
def test_parser(text, category, user_type):
    result = parse(text)
    assert result.category == category
    assert result.user_type == user_type
    assert 'and' not in result.keywords
    assert result == parse(text)


def test_student_food_and_explanation(client, make_service):
    make_service(name='A general food centre', eligibility='Everyone')
    student = make_service(name='Z food centre', eligibility='Students only')
    make_service(name='Shelter', category='Shelter')
    response = client.get('/api/search/smart', params={'q': "I'm a student and I need food"})
    assert response.status_code == 200
    data = response.json()
    assert data['fallback'] is False
    assert data['understood']['category']['slug'] == 'food'
    assert data['understood']['user_type'] == 'student'
    assert data['results'][0]['id'] == student.id
    assert len(data['results']) == 2


def test_sleep_maps_to_shelter(client, make_service):
    expected = make_service(category='Shelter')
    data = client.get('/api/search/smart', params={'q': 'somewhere to sleep tonight'}).json()
    assert [s['id'] for s in data['results']] == [expected.id]


@pytest.mark.parametrize('q', ['', '  ', '\t', None])
def test_blank_queries(client, q):
    assert client.get('/api/search/smart', params={} if q is None else {'q': q}).status_code == 422


@pytest.mark.parametrize('params', [
    {'sort': 'nearest'}, {'sort': 'invalid'}, {'lat': 48}, {'lng': -89},
    {'max_km': 2}, {'lat': 91, 'lng': 0}, {'lat': 48, 'lng': -89, 'max_km': 0},
])
def test_invalid_search_params(client, params):
    assert client.get('/api/search/smart', params={'q': 'food', **params}).status_code == 422


def test_nonsense_falls_back_to_original_keyword_query(client, make_service):
    make_service()
    data = client.get('/api/search/smart', params={'q': 'xyzzy blorb'}).json()
    assert data == {'understood': {'category': None, 'keywords': [], 'user_type': None},
                    'results': [], 'fallback': True}


@pytest.mark.parametrize('component', ['parser', 'ranking'])
def test_nlp_exception_uses_keyword_order_once(client, make_service, monkeypatch, component):
    make_service(name='A food bank', latitude=48.48)
    make_service(name='Z food bank', latitude=48.38)
    calls = []
    def broken(*args):
        calls.append(1)
        raise RuntimeError('forced NLP failure')
    if component == 'parser':
        monkeypatch.setattr(smart_search.parser, 'parse', broken)
    else:
        monkeypatch.setattr(smart_search.ranking, 'rank', broken)
    data = client.get('/api/search/smart', params={
        'q': 'food bank', 'lat': 48.38, 'lng': -89.2477,
    }).json()
    assert data['fallback'] is True
    assert [s['name'] for s in data['results']] == ['A food bank', 'Z food bank']
    assert all(s['distance_km'] is not None for s in data['results'])
    assert len(calls) == 1


def test_stopwords_still_fall_back_to_keyword_matches(client, make_service):
    make_service(name='Please help')
    data = client.get('/api/search/smart', params={'q': 'please help'}).json()
    assert data['fallback'] is True
    assert len(data['results']) == 1


def test_keyword_candidates_without_category(client, make_service):
    expected = make_service(name='Winter support')
    data = client.get('/api/search/smart', params={'q': 'find winter'}).json()
    assert data['fallback'] is False
    assert [s['id'] for s in data['results']] == [expected.id]


def test_sort_and_radius(client, make_service):
    make_service(name='A food', latitude=48.48)
    make_service(name='Z food', latitude=48.38)
    params = {'q': 'food', 'lat': 48.38, 'lng': -89.2477}
    nearest = client.get('/api/search/smart', params={**params, 'sort': 'nearest'}).json()
    assert [s['name'] for s in nearest['results']] == ['Z food', 'A food']
    names = client.get('/api/search/smart', params={**params, 'sort': 'name'}).json()
    assert [s['name'] for s in names['results']] == ['A food', 'Z food']
    limited = client.get('/api/search/smart', params={**params, 'max_km': 2}).json()
    assert [s['name'] for s in limited['results']] == ['Z food']


def test_saved_distance_explicit_override_and_history(client, make_service, make_user, auth_headers, db_session):
    make_service(name='Near food', latitude=48.38)
    make_service(name='Far food', latitude=48.48)
    user = make_user(max_distance_km=2, user_type='student')
    params = {'q': 'food', 'lat': 48.38, 'lng': -89.2477}
    data = client.get('/api/search/smart', params=params, headers=auth_headers(user)).json()
    assert [s['name'] for s in data['results']] == ['Near food']
    assert data['understood']['user_type'] == 'student'
    history = recent_searches(db_session, user)
    assert len(history) == 1 and history[0].query == 'food'
    assert history[0].category_id == data['understood']['category']['id']
    data = client.get('/api/search/smart', params={**params, 'max_km': 20}, headers=auth_headers(user)).json()
    assert len(data['results']) == 2
    data = client.get('/api/search/smart', params={'q': 'food'}, headers=auth_headers(user)).json()
    assert len(data['results']) == 2  # saved radius needs a location
    client.get('/api/search/smart', params={'q': 'xyzzy'}, headers=auth_headers(user))
    assert recent_searches(db_session, user)[0].category_id is None


def test_invalid_token_is_not_treated_as_visitor(client):
    assert client.get('/api/search/smart?q=food', headers={'Authorization': 'Bearer broken'}).status_code == 401


def test_unknown_category_falls_back_without_results(client):
    assert client.get('/api/search/smart?q=hungry').json()['fallback'] is True
