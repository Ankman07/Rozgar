import logging

from django.http import JsonResponse
from django.shortcuts import render
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from registration.supabase_client import supabase

logger = logging.getLogger(__name__)

# Form field -> required? for each Supabase table. Spellings match the table columns.
LABORER_FIELDS = {
    'name': True,
    'age': False,
    'gender': False,
    'contact': False,
    'aadhaar': False,
    'education': False,
    'skill': True,
    'current_location': True,
    'language': False,
}
CONTRACTOR_FIELDS = {
    'company_name': True,
    'buisness_type': True,
    'contact_details': True,
    'pan': False,
    'job_posting': False,
    'operational_location': False,
}


def registration_portal(request):
    """Render the main registration portal page."""
    return render(request, 'registration_portal.html')


def _register(request, table, fields):
    """Validate the posted form against `fields` and insert it into the Supabase `table`."""
    data = {name: request.POST.get(name, '').strip() for name in fields}
    missing = [name for name, required in fields.items() if required and not data[name]]
    if missing:
        return JsonResponse({'error': f"Missing required fields: {', '.join(missing)}"}, status=400)

    try:
        # supabase-py raises on failure; reaching the next line means the row was inserted.
        # Blank optional fields are stored as NULL (an empty string would fail for numeric columns like age).
        supabase.from_(table).insert({name: value or None for name, value in data.items()}).execute()
    except Exception:
        logger.exception('Supabase insert into %s failed', table)
        return JsonResponse({'error': 'Could not save your registration. Please try again.'}, status=502)

    return JsonResponse({'message': 'Registered successfully.'}, status=201)


# Exempt from CSRF because these are called cross-origin by the React frontend and
# there is no session-based auth to protect yet. Revisit when login is implemented.
@csrf_exempt
@require_POST
def register_laborer(request):
    return _register(request, 'laborer', LABORER_FIELDS)


@csrf_exempt
@require_POST
def register_contractor(request):
    return _register(request, 'contractor', CONTRACTOR_FIELDS)
