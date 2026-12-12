# Organizations

**Stage: concept.** Off by default. Not released. Release-candidate build first, on an in-app mock. See the [RC build spec](organizations-rc-build-spec.md).

- An **Organization** is a rescue or research group with a coverage area.
- A user joins with an invite code. An operator approves. Joining shares nothing.
- A user **Shares** each Sighting on purpose. They can revoke it.
- Members see **Shared Sightings** as **Pins** on a map.
- Members comment and react on Pins.
- Data lives in server-only Firestore ([ADR-0008](../adr/0008-firestore-for-organizations.md)).
- Operator tools are out of scope.
