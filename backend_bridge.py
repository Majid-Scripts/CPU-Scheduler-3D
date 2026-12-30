
import json
import subprocess
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "127.0.0.1"
PORT = 8765

HERE = Path(__file__).resolve().parent
EXE = HERE / "Backend.exe"

VALID_ALGORITHMS = {"fcfs", "sjf", "srtf", "rr"}


def prepare_request(data):
    algorithm = str(data.get("algorithm", "")).strip().lower()

    if algorithm not in VALID_ALGORITHMS:
        raise ValueError("Invalid scheduling algorithm.")

    processes = data.get("processes")

    if not isinstance(processes, list) or not processes:
        raise ValueError("At least one process is required.")

    if len(processes) > 100:
        raise ValueError("Maximum 100 processes are allowed.")

    cleaned = []

    for index, process in enumerate(processes):
        arrival = int(process.get("arrival", 0))
        burst = int(process.get("burst", 0))

        if arrival < 0:
            raise ValueError("Arrival time cannot be negative.")

        if burst <= 0:
            raise ValueError("Burst time must be greater than zero.")

        cleaned.append({
            "pid": str(process.get("pid", f"P{index + 1}")),
            "arrival": arrival,
            "burst": burst
        })

    quantum = None

    if algorithm == "rr":
        quantum = int(data.get("quantum", 0))

        if quantum <= 0:
            raise ValueError("Time quantum must be greater than zero.")

    return algorithm, cleaned, quantum


def run_cpp_backend(algorithm, processes, quantum):
    if not EXE.exists():
        raise FileNotFoundError(f"Backend executable not found: {EXE}")

    # Backend.cpp expects plain-text stdin.
    lines = [algorithm, str(len(processes))]

    for process in processes:
        lines.append(f"{process['arrival']} {process['burst']}")

    if algorithm == "rr":
        lines.append(str(quantum))

    backend_stdin = "\n".join(lines) + "\n"

    result = subprocess.run(
        [str(EXE), "--json"],
        input=backend_stdin,
        text=True,
        capture_output=True,
        timeout=30,
        cwd=str(HERE)
    )

    if result.returncode != 0:
        raise RuntimeError(
            result.stderr.strip()
            or result.stdout.strip()
            or "C++ backend execution failed."
        )

    try:
        raw = json.loads(result.stdout)
    except json.JSONDecodeError:
        raise RuntimeError(
            f"Invalid JSON from C++ backend: {result.stdout}"
        )

    if raw.get("status") != "ok":
        raise RuntimeError(
            raw.get("message", "C++ scheduling failed.")
        )

    return raw


def normalize_results(raw):
    # Match the exact ProcessResult interface in types.ts.
    process_results = []

    for process in raw.get("processes", []):
        process_results.append({
            "pid": process["id"],
            "arrival": process["at"],
            "burst": process["bt"],
            "completion": process["ct"],
            "turnaround": process["tat"],
            "waiting": process["wt"]
        })

    # Match the exact GanttSegment interface.
    gantt = []

    for segment in raw.get("gantt", []):
        gantt.append({
            "pid": segment["id"],
            "start": segment["start"],
            "end": segment["end"]
        })

    makespan = max(
        (segment["end"] for segment in gantt),
        default=0
    )

    # Return the exact ScheduleResult structure expected by React.
    response = {
        "algorithm": str(raw["algorithm"]).upper(),
        "gantt": gantt,
        "results": process_results,
        "avgWaiting": raw["average_waiting_time"],
        "avgTurnaround": raw["average_turnaround_time"],
        "makespan": makespan
    }

    if raw.get("quantum") is not None:
        response["quantum"] = raw["quantum"]

    return response


class SchedulerHandler(BaseHTTPRequestHandler):

    def send_json(self, status, data):
        body = json.dumps(data).encode("utf-8")

        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "http://localhost:3000")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_json(200, {"status": "ok"})

    def do_GET(self):
        if self.path == "/health":
            self.send_json(200, {
                "ok": True,
                "backend": str(EXE),
                "exists": EXE.exists()
            })
        else:
            self.send_json(404, {"error": "Endpoint not found"})

    def do_POST(self):
        if self.path != "/schedule":
            self.send_json(404, {"error": "Endpoint not found"})
            return

        try:
            length = int(self.headers.get("Content-Length", 0))
            data = json.loads(
                self.rfile.read(length).decode("utf-8")
            )

            algorithm, processes, quantum = prepare_request(data)

            raw = run_cpp_backend(
                algorithm,
                processes,
                quantum
            )

            response = normalize_results(raw)
            self.send_json(200, response)

        except Exception as error:
            self.send_json(400, {
                "status": "error",
                "message": str(error)
            })

    def log_message(self, format, *args):
        print("[HTTP]", format % args)


if __name__ == "__main__":
    print(f"CPU Scheduler bridge listening at http://{HOST}:{PORT}")
    print(f"Backend executable: {EXE}")
    print(f"Backend exists: {EXE.exists()}")

    server = ThreadingHTTPServer(
        (HOST, PORT),
        SchedulerHandler
    )

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nBridge stopped.")
        server.server_close()
