# Connect Android Phone to Expo for Development
Two paths. Pairing uses the IP and port from the pairing dialog; connecting uses the ones on the main Wireless Debugging screen.

## New Wi-Fi network? 
Restart Metro, because of stale IP

## Phone: Wireless Debugging
- Android Phone: Settings -> System -> Developer Options -> **Wireless Debugging**
- Open & Pair Device with Pairing Code. Open the list for the ip and port. Use in in `adb pair` or `adb connect`.

## ADB: Android Debug Bridge
```bash
adb kill-server
adb devices
adb pair <ip>:<port>
adb connect <ip>:<port>
```

# Useful Commands
- `npx` Node Package eXecute
  - `expo start`
  - `expo run:android --device`: build the native app, install it on the phone, start Metro
  - `supabase`
    - `status`
    - `stop`
    - `start`
    - `db pull <name>`: save Studio's changes as a migration
    - `db reset`: rebuild the database from the migrations (wipes the data)
    - `functions serve`: run the Edge Functions locally; saving a file reloads it, secrets come from `supabase/functions/.env`
    - `test new <name>`: a new test file in `supabase/tests/`
- `npm` Node Package Manager
  - `run check`: type check, then lint, then the app's tests
  - `run lint`
  - `test`: the app's tests (Jest)
  - `test -- day-screen`: only the app's test files whose name matches
  - `run test:db`: the database tests (pgTAP)
- `docker`
  - `info`
  - `ps`: the running containers
