from django import forms
from django.conf import settings
from django.core.validators import RegexValidator
from django.contrib.auth.password_validation import CommonPasswordValidator, MinimumLengthValidator
from django.core.exceptions import ValidationError


def access_context(request):
    return {"access_open": settings.ACCESS_OPEN, "contact": settings.ACCESS_CONTACT,
            "retention_days": settings.ACCESS_RETENTION_DAYS, "controller": settings.ACCESS_CONTROLLER,
            "legal_basis": settings.ACCESS_LEGAL_BASIS}


validate_username = RegexValidator(r"\A[A-Za-z0-9._-]+\Z",
                                   "Utilisez des lettres sans accent, des chiffres, un point, un tiret ou un tiret bas.")


class RequestForm(forms.Form):
    username = forms.CharField(label="Identifiant", max_length=150, validators=[validate_username])
    email = forms.EmailField(label="Adresse e-mail", max_length=254,
                            widget=forms.EmailInput(attrs={"autocomplete": "email"}))
    password = forms.CharField(label="Mot de passe", max_length=256, strip=False,
                               validators=[MinimumLengthValidator(14).validate, CommonPasswordValidator().validate],
                               widget=forms.PasswordInput(attrs={"autocomplete": "new-password"}),
                               help_text="Au moins 14 caractères. Évitez les mots de passe courants.")
    reason = forms.CharField(label="Motif (facultatif)", max_length=400, required=False,
                             widget=forms.Textarea(attrs={"rows": 2}))
    informed = forms.BooleanField(label="J’ai lu les informations sur le traitement de mes données.")

    def clean_email(self):
        value = self.cleaned_data["email"].lower()
        if len(value) > 254:
            raise ValidationError("Adresse trop longue.")
        return value
