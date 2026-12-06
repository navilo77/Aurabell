# Floor Feature Architecture Proposal
Status: OWNER-APPROVED / ARCHITECTURE FINALIZATION
Not implemented.

## Summary
Floor-specific adaptive features are reusable platform features activated per Floor, with optional Store eligibility and Product capability.

## Core Rules
- Floor remains global.
- `stores.floor_id` is **NOT NULL** (per DEC-FLOOR-019 / ADR-018); every store belongs to exactly one floor.
- No `floor_stores`.
- No Floor hard delete.
- Inactive Floor hidden from discovery.
- Store status independent.
- Super-admin-only Floor mutation/reassignment.
- No Floor schema modification in this phase.

## Feature Flow
Platform availability -> Floor activation -> optional Store eligibility -> optional Product capability -> user authorization/consent.

## Future Examples
Aura Skin Care -> Skin Analysis / Skin Scan
Aura Fashion -> Virtual Try-On
Aura Gadget -> Gadget Compatibility Checker
Aura Home -> Room Visualizer
Aura Jewelry -> Virtual Jewelry Try-On
Aura Footwear -> Virtual Shoe Try-On
Aura Furniture -> AR Furniture Placement