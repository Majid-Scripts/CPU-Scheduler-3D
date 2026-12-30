CPU Scheduler backend bridge

1. Copy backend_bridge.py into the OS Project folder beside Backend.exe.
2. In the GUI root (same folder as package.json), create .env.local containing:
   NEXT_PUBLIC_SCHEDULER_ENDPOINT=http://127.0.0.1:8765/schedule
3. Start the bridge in PowerShell:
   & "D:\Vs Code\Python\python.exe" backend_bridge.py
4. Check http://127.0.0.1:8765/health in your browser.
5. Start the GUI in another terminal with pnpm dev.

Note: This bridge invokes Backend.exe --json. Keep Backend.exe and this file in the same folder.
