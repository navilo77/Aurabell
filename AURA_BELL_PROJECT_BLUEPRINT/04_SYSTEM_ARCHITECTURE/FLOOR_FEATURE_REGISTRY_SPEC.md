# Floor Feature Registry Spec
Status: OWNER-APPROVED / ARCHITECTURE FINALIZATION
Not implemented.

## Registry Model
Code-defined, version-controlled Feature Registry. Each feature has:
- feature_key
- name
- description
- category
- version
- requires_store_eligibility
- requires_product_capability
- privacy_level
- data_retention_policy
- medical_disclaimer_required
- is_active

## DB Metadata
Database stores only activation/eligibility/capability metadata where justified. Registry implementation remains code-defined.