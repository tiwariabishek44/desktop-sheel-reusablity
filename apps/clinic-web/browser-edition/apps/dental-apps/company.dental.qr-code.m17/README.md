# QR Code — clinic patient intake

This first-party Browser Edition app requires `patient_record.access`, matching Patient Record access for Admin, Doctor, and Reception.

The Worker returns the current clinic's stable intake key after resolving the signed-in clinic session. The app combines that key with the Browser Edition's public intake page, renders the clinic-specific link and QR code, and provides a copy action with confirmation. It can download a high-resolution PNG registration poster guided by the supplied Sagun Dental reference, including the current clinic logo (or an initials fallback), clinic name, patient instructions, the scannable QR code, and the full form link. The logo is requested through the authenticated host media channel and never exposes its private storage location. The browser applies its configured download behavior, usually saving to Downloads. The link key is an opaque high-entropy value; the public form never accepts a tenant ID or database binding.

The QR page uses the shared Browser Edition scroll viewport so its clinic link
and download controls remain reachable in short windows. The flyer is encoded
as a PNG Blob URL for browser downloads.

`patient-intake.html` collects only full name, age, phone, sex (Male by default), address, and optional emergency contact name, relation, and phone. It submits to the public Worker route, which stores the submission as pending in the clinic's Clinic D1. Clinic users review and save submissions in Patient Record.
