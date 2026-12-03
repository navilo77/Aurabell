# Floor Feature Activation Spec
Status: OWNER-APPROVED / ARCHITECTURE FINALIZATION
Not implemented.

## Activation Precedence
1. Platform availability
2. Floor activation
3. Optional Store eligibility
4. Optional Product capability
5. User authorization and consent

## Inactive/Disabled Behavior
- Inactive Floor: hidden from discovery; feature unavailable.
- Disabled Feature: feature unavailable with graceful fallback.
- Missing module: fail closed, no partial feature exposure.
- No hard deletion of Floor.

## Compatibility
Floor schema remains unchanged. Activation uses separate metadata tables.