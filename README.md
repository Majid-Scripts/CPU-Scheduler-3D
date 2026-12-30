# CPU Scheduler 3D

An interactive 3D CPU process scheduling simulator developed for the
Operating Systems project at **HITEC University, Taxila**.

The project combines a C++ scheduling engine, a Python HTTP bridge, and
a modern Next.js web interface. It allows users to simulate CPU
scheduling algorithms, visualize process execution, and analyze
scheduling performance through an interactive Gantt chart and a 3D CPU
environment.

## Features

### CPU Scheduling Algorithms

Supports four major CPU scheduling algorithms:

-   **First Come, First Served (FCFS)** --- Non-preemptive.
-   **Shortest Job First (SJF)** --- Non-preemptive.
-   **Shortest Remaining Time First (SRTF)** --- Preemptive.
-   **Round Robin (RR)** --- Preemptive, with configurable time quantum.

### Process Management

-   Add processes with arrival time and burst time.
-   Automatically generated process IDs (`P1`, `P2`, ...).
-   Support for up to 100 processes.
-   Input validation for process values.
-   Configurable Round Robin time quantum.

### Scheduling Results

-   Interactive Gantt chart.
-   Process execution order and idle periods.
-   Completion time (CT).
-   Turnaround time (TAT).
-   Waiting time (WT).
-   Average waiting time.
-   Average turnaround time.
-   Total makespan.

### 3D CPU Visualization

-   Interactive 3D CPU and motherboard environment.
-   Visual representation of processes and their execution.
-   Animated process movement between scheduling states.
-   CPU core and execution visual effects.
-   Bloom glow and lighting effects.
-   Background particles and circuit-board details.
-   Process completion animations with glow rings and particle bursts.
-   Smooth camera movement and transitions.

### Simulation Playback

-   Playback controls for observing process execution.
-   Visual tracking of process state changes.
-   Synchronization between scheduling results and the 3D visualization.

## Technology Stack

  Technology                    Purpose
  ----------------------------- ----------------------------------------
  C++17                         Scheduling algorithms and calculations
  Python 3                      HTTP bridge between frontend and C++
  Next.js 16                    Frontend framework
  React                         User interface
  TypeScript                    Frontend development
  React Three Fiber             3D rendering
  Three.js                      3D graphics
  @react-three/postprocessing   Visual effects and Bloom
  pnpm                          Package management

## Project Architecture

The application follows a three-layer architecture:

``` text
┌──────────────────────────────────┐
│          Next.js Frontend        │
│          http://localhost:3000   │
│                                  │
│  User Interface                  │
│  Gantt Chart                     │
│  3D CPU Visualization            │
│  Playback Controls               │
└────────────────┬─────────────────┘
                 │
                 │ HTTP POST /schedule
                 ▼
┌──────────────────────────────────┐
│          Python Bridge           │
│          127.0.0.1:8765          │
│                                  │
│  Request Validation              │
│  JSON Input/Output               │
└────────────────┬─────────────────┘
                 │
                 │ stdin / stdout
                 ▼
┌──────────────────────────────────┐
│          C++ Backend             │
│          Backend.exe             │
│                                  │
│  FCFS                            │
│  SJF                             │
│  SRTF                            │
│  Round Robin                     │
│  Scheduling Calculations         │
└──────────────────────────────────┘
```

The frontend sends process information to the Python bridge. The bridge
validates the request, passes the scheduling input to the C++
executable, and returns the calculated results in JSON format.

**Important:** The actual scheduling algorithms and performance
calculations are implemented in C++. Python handles communication, while
the frontend handles visualization and user interaction.

## Requirements

This setup guide is intended for Windows.

-   Windows 10 or Windows 11.
-   Node.js.
-   pnpm.
-   Python 3.
-   Microsoft C++ Build Tools (required only when rebuilding the C++
    backend).
-   Project source files.

## Setup and Run

### 1. Open the project directory

Open PowerShell and navigate to the project folder:

``` powershell
cd "F:\5th Sem Projects\OS Project"
```

### 2. Install frontend dependencies

``` powershell
pnpm install
```

### 3. Build the C++ backend (if needed)

Open Visual Studio Developer PowerShell or a terminal where the MSVC
compiler is available.

Run:

``` powershell
cl /EHsc /std:c++17 /W4 Backend.cpp /Fe:Backend.exe
```

If `Backend.exe` is already compiled and up to date, this step can be
skipped.

### 4. Start the Python bridge

Open the first PowerShell terminal in the project directory.

``` powershell
python backend_bridge.py
```

The bridge listens at:

``` text
http://127.0.0.1:8765
```

Check whether the bridge is running:

``` powershell
Invoke-RestMethod -Uri "http://127.0.0.1:8765/health" -Method GET
```

Keep this terminal running.

### 5. Start the frontend

Open a second PowerShell terminal in the project directory.

``` powershell
pnpm dev
```

When the development server starts, open:

``` text
http://localhost:3000
```

Keep both the Python bridge and frontend development server running
while using the simulator.

## Configuration

The frontend communicates with the Python bridge through the endpoint
configured in `.env.local`.

``` env
NEXT_PUBLIC_SCHEDULER_ENDPOINT=http://127.0.0.1:8765/schedule
```

Make sure the configured endpoint matches the address and port used by
`backend_bridge.py`.

## Scheduling Metrics

The simulator calculates the following metrics for every process.

### 1. Completion Time (CT)

The time at which a process finishes execution.

### 2. Turnaround Time (TAT)

The total time taken by a process from arrival until completion.

``` text
TAT = Completion Time - Arrival Time
```

### 3. Waiting Time (WT)

The total time a process spends waiting in the ready queue.

``` text
WT = Turnaround Time - Burst Time
```

### Average Waiting Time

``` text
Average WT = Sum of Waiting Times / Number of Processes
```

### Average Turnaround Time

``` text
Average TAT = Sum of Turnaround Times / Number of Processes
```

### Makespan

The total time covered by the complete schedule, including idle periods.

## Backend Input / Output

The C++ backend supports JSON output mode.

Run:

``` powershell
.\Backend.exe --json
```

In this mode, the backend reads the scheduling algorithm and process
information from standard input and returns the calculated scheduling
results as JSON.

The Python bridge manages communication between the frontend and the C++
executable.

## Project Structure

The main project files are organized as follows:

``` text
OS Project/
│
├── app/
│   └── Next.js application routes
│
├── components/
│   ├── scene/
│   │   └── 3D visualization components
│   ├── control/
│   │   └── Simulation controls
│   └── Other frontend components
│
├── hooks/
│   └── Custom React hooks
│
├── lib/
│   └── Types, scheduling adapters and utilities
│
├── public/
│   └── Static assets
│
├── Backend.cpp
├── Backend.exe
├── backend_bridge.py
├── .env.local
├── package.json
├── pnpm-lock.yaml
└── README.md
```

Additional files and folders may exist depending on the development
environment.

## Production Build

To check whether the Next.js application can compile for production,
run:

``` powershell
pnpm build
```

A successful build generates an optimized production application.

To run the production version after building:

``` powershell
pnpm start
```

The Python bridge must also be running for scheduling requests to work.

## Input Validation and Limitations

-   The simulator supports FCFS, SJF, SRTF, and Round Robin.
-   Round Robin requires a positive time quantum.
-   Arrival times must be non-negative.
-   Burst times must be positive.
-   The simulator supports up to 100 processes.
-   Scheduling calculations are performed by the C++ backend.
-   The Python bridge validates requests before passing them to the
    backend.

## Future Improvements

Possible future enhancements include:

-   Additional scheduling algorithms.
-   More advanced simulation analytics.
-   Exportable scheduling reports.
-   Improved visualization and customization.
-   Additional test cases and performance comparisons.

## Academic Project

**Project:** CPU Scheduler 3D\
**Course:** Operating Systems\
**Department:** Cyber Security\
**University:** HITEC University, Taxila\
**Project Type:** Undergraduate Academic Project

------------------------------------------------------------------------

*Developed as an interactive learning tool to demonstrate CPU scheduling
concepts, process execution, and operating system performance metrics.*
