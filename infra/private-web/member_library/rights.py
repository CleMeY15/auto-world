"""Private operator actions invoked by manage under the authority identity."""
import argparse
import json

import django

from .contract import document_valid


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("export", "erase"))
    parser.add_argument("username")
    args = parser.parse_args()
    django.setup()
    from django.contrib.auth import get_user_model
    from django.db import IntegrityError, OperationalError, transaction
    from .models import Collection

    owner = get_user_model().objects.filter(username=args.username).first()
    if owner is None:
        raise SystemExit("Compte introuvable.")
    empty = {"favorites": [], "searches": []}
    try:
        with transaction.atomic():
            records = Collection.objects.filter(owner=owner)
            row = records.first()
            if row and (row.format != 1 or not document_valid(row.document)):
                raise SystemExit("Format inconnu. Intervention requise.")
            if args.action == "export":
                print(json.dumps(row.document if row else empty, ensure_ascii=True))
            elif row is None:
                Collection.objects.create(owner=owner, document=empty, revision=1)
            elif not records.filter(revision=row.revision).update(document=empty, revision=row.revision+1):
                raise SystemExit("Collection modifiée. Reprendre après vérification.")
    except (IntegrityError, OperationalError):
        raise SystemExit("Collection indisponible. Reprendre après vérification.") from None


if __name__ == "__main__":
    main()
