---
name: liveFix watch never runs under Jest without a physical-device mock
description: __DEV__ plus no Device.isDevice takes the emulator stub; mock expo-device
---

A test that expects `watchPositionAsync` from `startLocationCapture` needs `jest.mock('expo-device', () => ({ isDevice: true }))`; otherwise the dev stub resolves at once and the watch is never called.
