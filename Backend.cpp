// Process Scheduling Simulator - C++17 backend
// Algorithms: FCFS, SJF (non-preemptive), SRTF (preemptive), Round Robin
//
// Normal run: numbered console menu.
// Run with --json for machine-readable output, no menu and no prompts.
// JSON mode input (standard input, separated by spaces or new lines):
//     algorithm   fcfs | sjf | srtf | rr
//     n           number of processes (1 to 100)
//     AT BT       repeated n times
//     quantum     only when the algorithm is rr

#include <algorithm>
#include <cctype>
#include <iomanip>
#include <iostream>
#include <queue>
#include <string>
#include <vector>

using namespace std;

const int MAX_PROCESSES = 100;
const int MAX_TIME = 10000;   // upper limit for AT, BT and quantum

struct Process {
    int number = 0;      // 1 for P1, 2 for P2, ...
    string id;
    int at = 0;          // arrival time
    int bt = 0;          // burst time
    int remaining = 0;   // burst time still to be executed
    int ct = 0;          // completion time
    int tat = 0;         // turnaround time
    int wt = 0;          // waiting time
};

struct Segment {
    string id;           // process ID or "IDLE"
    int start;
    int end;
};

// ---------------- Helper functions ----------------

// Sort by arrival time; equal arrivals are ordered by process number
bool arrivesBefore(const Process& a, const Process& b) {
    if (a.at != b.at) return a.at < b.at;
    return a.number < b.number;
}

// ---------------- Scheduling algorithms ----------------

void runFCFS(vector<Process>& p, vector<Segment>& gantt) {
    sort(p.begin(), p.end(), arrivesBefore);
    int time = 0;

    for (Process& current : p) {
        if (time < current.at) {                  // CPU has nothing to do
            gantt.push_back({"IDLE", time, current.at});
            time = current.at;
        }
        gantt.push_back({current.id, time, time + current.bt});
        time += current.bt;
        current.remaining = 0;
        current.ct = time;
    }
}

void runSJF(vector<Process>& p, vector<Segment>& gantt) {
    sort(p.begin(), p.end(), arrivesBefore);
    int time = 0;
    int completed = 0;
    // Safe: main() limits the number of processes to MAX_PROCESSES (100)
    int n = static_cast<int>(p.size());

    while (completed < n) {
        // Find the arrived, unfinished process with the smallest burst time.
        // Because p is sorted, using "<" keeps the earlier arrival on a tie.
        int best = -1;
        for (int i = 0; i < n; i++) {
            if (p[i].at <= time && p[i].remaining > 0) {
                if (best == -1 || p[i].bt < p[best].bt) best = i;
            }
        }

        if (best == -1) {
            // Jump to the next arrival (first unfinished process in sorted order)
            int next = 0;
            while (p[next].remaining == 0) next++;
            gantt.push_back({"IDLE", time, p[next].at});
            time = p[next].at;
            continue;
        }

        gantt.push_back({p[best].id, time, time + p[best].bt});
        time += p[best].bt;
        p[best].remaining = 0;
        p[best].ct = time;
        completed++;
    }
}

void runSRTF(vector<Process>& p, vector<Segment>& gantt) {
    sort(p.begin(), p.end(), arrivesBefore);
    int time = 0;
    int completed = 0;
    // Safe: main() limits the number of processes to MAX_PROCESSES (100)
    int n = static_cast<int>(p.size());

    // Simulate one time unit at a time, so every new arrival is checked
    while (completed < n) {
        int best = -1;
        for (int i = 0; i < n; i++) {
            if (p[i].at <= time && p[i].remaining > 0) {
                if (best == -1 || p[i].remaining < p[best].remaining) best = i;
            }
        }

        string runningId = (best == -1) ? "IDLE" : p[best].id;

        // Same process as the last time unit: extend its segment.
        // A different process: start a new segment.
        if (!gantt.empty() && gantt.back().id == runningId) {
            gantt.back().end = time + 1;
        } else {
            gantt.push_back({runningId, time, time + 1});
        }
        time++;

        if (best != -1) {
            p[best].remaining--;
            if (p[best].remaining == 0) {
                p[best].ct = time;
                completed++;
            }
        }
    }
}

void runRoundRobin(vector<Process>& p, vector<Segment>& gantt, int quantum) {
    sort(p.begin(), p.end(), arrivesBefore);
    queue<int> ready;          // indexes of processes waiting for the CPU
    int time = 0;
    int next = 0;              // next process that has not arrived yet
    int completed = 0;
    // Safe: main() limits the number of processes to MAX_PROCESSES (100)
    int n = static_cast<int>(p.size());

    while (completed < n) {
        while (next < n && p[next].at <= time) ready.push(next++);

        if (ready.empty()) {
            gantt.push_back({"IDLE", time, p[next].at});
            time = p[next].at;
            continue;
        }

        int i = ready.front();
        ready.pop();

        int runTime = min(quantum, p[i].remaining);
        // Segments are never merged: each one is a separate time slice
        gantt.push_back({p[i].id, time, time + runTime});
        time += runTime;
        p[i].remaining -= runTime;

        // Processes that arrived during this slice (or exactly at its end)
        // join the queue BEFORE the interrupted process
        while (next < n && p[next].at <= time) ready.push(next++);

        if (p[i].remaining > 0) {
            ready.push(i);
        } else {
            p[i].ct = time;
            completed++;
        }
    }
}

// ---------------- Calculations ----------------

void calculateTimes(vector<Process>& p, double& avgWT, double& avgTAT) {
    double totalWT = 0, totalTAT = 0;
    for (Process& current : p) {
        current.tat = current.ct - current.at;
        current.wt = current.tat - current.bt;
        totalWT += current.wt;
        totalTAT += current.tat;
    }
    avgWT = totalWT / p.size();
    avgTAT = totalTAT / p.size();

    // Show results in P1, P2, P3 ... order
    sort(p.begin(), p.end(), [](const Process& a, const Process& b) {
        return a.number < b.number;
    });
}

// ---------------- Console output ----------------

void displayGanttChart(const vector<Segment>& gantt) {
    const size_t LINE_LIMIT = 72;   // long charts continue on a new row

    cout << "\nGantt Chart:\n";
    size_t i = 0;
    while (i < gantt.size()) {
        string border = "+";
        string names = "|";
        string times = to_string(gantt[i].start);

        // Add blocks to this row until it is full
        while (i < gantt.size()) {
            const Segment& s = gantt[i];
            int width = max({5, static_cast<int>(s.id.size()) + 2,
                             static_cast<int>(to_string(s.end).size()) + 1});
            if (border.size() > 1 && border.size() + width + 1 > LINE_LIMIT) break;

            int left = (width - static_cast<int>(s.id.size())) / 2;
            int right = width - static_cast<int>(s.id.size()) - left;

            border += string(width, '-') + "+";
            names += string(left, ' ') + s.id + string(right, ' ') + "|";

            // Put the end time directly under the closing "+"
            times += string(border.size() - 1 - times.size(), ' ') + to_string(s.end);
            i++;
        }

        cout << border << '\n' << names << '\n' << border << '\n' << times << '\n';
    }
}

void printTableLine() {
    cout << "+-------+-------+-------+-------+-------+-------+\n";
}

void displayResults(const vector<Process>& p, double avgWT, double avgTAT) {
    cout << '\n';
    printTableLine();
    cout << "| PID   | AT    | BT    | CT    | TAT   | WT    |\n";
    printTableLine();

    cout << left;
    for (const Process& c : p) {
        cout << "| " << setw(6) << c.id
             << "| " << setw(6) << c.at
             << "| " << setw(6) << c.bt
             << "| " << setw(6) << c.ct
             << "| " << setw(6) << c.tat
             << "| " << setw(6) << c.wt << "|\n";
    }
    cout << right;
    printTableLine();

    cout << fixed << setprecision(2);
    cout << "\nAverage Waiting Time    : " << avgWT << '\n';
    cout << "Average Turnaround Time : " << avgTAT << '\n';
}

// JSON is written by hand. All strings are fixed program text or "P<number>",
// so no character escaping and no external library are needed.
void displayJSON(const string& algorithm, int quantum,
                 const vector<Process>& p, const vector<Segment>& gantt,
                 double avgWT, double avgTAT) {
    cout << fixed << setprecision(2);
    cout << "{\"status\":\"ok\",\"algorithm\":\"" << algorithm << "\",\"quantum\":";
    if (algorithm == "rr") cout << quantum;
    else cout << "null";

    cout << ",\"processes\":[";
    for (size_t i = 0; i < p.size(); i++) {
        if (i > 0) cout << ',';
        cout << "{\"id\":\"" << p[i].id << "\",\"at\":" << p[i].at
             << ",\"bt\":" << p[i].bt << ",\"ct\":" << p[i].ct
             << ",\"tat\":" << p[i].tat << ",\"wt\":" << p[i].wt << '}';
    }

    cout << "],\"gantt\":[";
    for (size_t i = 0; i < gantt.size(); i++) {
        if (i > 0) cout << ',';
        cout << "{\"id\":\"" << gantt[i].id << "\",\"start\":" << gantt[i].start
             << ",\"end\":" << gantt[i].end << '}';
    }

    cout << "],\"average_waiting_time\":" << avgWT
         << ",\"average_turnaround_time\":" << avgTAT << "}\n";
}

int reportError(const string& message, bool json) {
    if (json) cout << "{\"status\":\"error\",\"message\":\"" << message << "\"}\n";
    else cerr << "Error: " << message << '\n';
    return 1;
}

// Reads a whole number in [low, high]. Rejects text, decimals and overflow.
bool readInt(int& value, int low, int high) {
    string text;
    if (!(cin >> text)) return false;

    size_t first = (text[0] == '-') ? 1 : 0;
    if (first == text.size() || text.size() - first > 9) return false;
    for (size_t i = first; i < text.size(); i++) {
        if (!isdigit(static_cast<unsigned char>(text[i]))) return false;
    }

    value = stoi(text);
    return value >= low && value <= high;
}

// ---------------- Scheduling ----------------

// "processes" is passed by value (a copy), so the original input stays
// unchanged and can be used again with another algorithm
void scheduleProcesses(const string& algorithm, vector<Process> processes,
                       int quantum, bool json) {
    vector<Segment> gantt;
    if (algorithm == "fcfs") {
        runFCFS(processes, gantt);
    } else if (algorithm == "sjf") {
        runSJF(processes, gantt);
    } else if (algorithm == "srtf") {
        runSRTF(processes, gantt);
    } else {
        runRoundRobin(processes, gantt, quantum);
    }

    double avgWT, avgTAT;
    calculateTimes(processes, avgWT, avgTAT);

    if (json) {
        displayJSON(algorithm, quantum, processes, gantt, avgWT, avgTAT);
        return;
    }

    cout << "\n================================================\n";
    if (algorithm == "fcfs") {
        cout << " First Come First Serve (FCFS)\n";
    } else if (algorithm == "sjf") {
        cout << " Shortest Job First (SJF) - Non-preemptive\n";
    } else if (algorithm == "srtf") {
        cout << " Shortest Remaining Time First (SRTF)\n";
    } else {
        cout << " Round Robin (RR), Time Quantum = " << quantum << '\n';
    }
    cout << "================================================\n";

    displayGanttChart(gantt);
    displayResults(processes, avgWT, avgTAT);
}

// ---------------- Console input ----------------

// Asks again until the user types one whole number from low to high.
// Returns false only if the input stream is closed.
bool promptInt(const string& prompt, int& value, int low, int high) {
    string line;
    while (true) {
        cout << prompt;
        if (!getline(cin, line)) return false;

        // Ignore spaces around the number
        size_t first = line.find_first_not_of(" \t\r");
        size_t last = line.find_last_not_of(" \t\r");
        string text = (first == string::npos) ? "" : line.substr(first, last - first + 1);

        // Only digits are allowed; 9 digits at most, so stoi cannot overflow
        bool valid = !text.empty() && text.size() <= 9 &&
                     text.find_first_not_of("0123456789") == string::npos;
        if (valid) {
            value = stoi(text);
            if (value >= low && value <= high) return true;
        }
        cout << "  Invalid input. Enter a whole number from "
             << low << " to " << high << ".\n";
    }
}

bool inputProcesses(vector<Process>& processes) {
    cout << "\n---------------- PROCESS INPUT ----------------\n";

    int n;
    if (!promptInt("Number of processes: ", n, 1, MAX_PROCESSES)) return false;

    processes.assign(n, Process());
    for (int i = 0; i < n; i++) {
        Process& c = processes[i];
        c.number = i + 1;
        c.id = "P" + to_string(i + 1);

        cout << '\n' << c.id << '\n';
        if (!promptInt("  Arrival Time: ", c.at, 0, MAX_TIME)) return false;
        if (!promptInt("  Burst Time  : ", c.bt, 1, MAX_TIME)) return false;
        c.remaining = c.bt;
    }
    return true;
}

// ---------------- Console menus ----------------

void displayMainMenu() {
    cout << "\n                MAIN MENU\n\n"
         << "[1] First Come First Serve (FCFS)\n"
         << "[2] Shortest Job First (SJF)\n"
         << "[3] Shortest Remaining Time First (SRTF)\n"
         << "[4] Round Robin (RR)\n"
         << "[5] Exit\n\n";
}

// Returns 1-4 for an algorithm, 5 for Exit (also used if input is closed)
int chooseAlgorithm() {
    int choice;
    if (!promptInt("Enter your choice: ", choice, 1, 5)) return 5;
    return choice;
}

void runConsole() {
    bool running = true;

    while (running) {
        displayMainMenu();
        int choice = chooseAlgorithm();
        if (choice == 5) break;

        vector<Process> processes;
        if (!inputProcesses(processes)) break;

        // Stay here while the user keeps using the same processes
        while (true) {
            string algorithm;
            if (choice == 1) algorithm = "fcfs";
            else if (choice == 2) algorithm = "sjf";
            else if (choice == 3) algorithm = "srtf";
            else algorithm = "rr";

            int quantum = 0;
            if (algorithm == "rr" &&
                !promptInt("\nTime Quantum: ", quantum, 1, MAX_TIME)) {
                running = false;
                break;
            }

            scheduleProcesses(algorithm, processes, quantum, false);

            cout << "\n[1] Run Another Algorithm (use the same processes)\n"
                 << "[2] Return to Main Menu (enter new processes)\n"
                 << "[3] Exit Program\n\n";

            int next;
            if (!promptInt("Enter your choice: ", next, 1, 3) || next == 3) {
                running = false;
                break;
            }
            if (next == 2) break;

            displayMainMenu();
            choice = chooseAlgorithm();
            if (choice == 5) {
                running = false;
                break;
            }
        }
    }

    cout << "\nProgram closed.\n";
}

// ---------------- JSON mode (used by Python) ----------------

int runJSON() {
    const bool json = true;
    string algorithm;
    cin >> algorithm;
    for (char& c : algorithm) {
        // tolower() returns an int, so convert the result back to char
        c = static_cast<char>(tolower(static_cast<unsigned char>(c)));
    }

    if (algorithm != "fcfs" && algorithm != "sjf" &&
        algorithm != "srtf" && algorithm != "rr") {
        return reportError("Algorithm must be fcfs, sjf, srtf or rr", json);
    }

    int n;
    if (!readInt(n, 1, MAX_PROCESSES)) {
        return reportError("Number of processes must be a whole number from 1 to 100", json);
    }

    vector<Process> processes(n);
    for (int i = 0; i < n; i++) {
        Process& c = processes[i];
        c.number = i + 1;
        c.id = "P" + to_string(i + 1);

        if (!readInt(c.at, 0, MAX_TIME)) {
            return reportError(c.id + ": arrival time must be a whole number from 0 to 10000", json);
        }
        if (!readInt(c.bt, 1, MAX_TIME)) {
            return reportError(c.id + ": burst time must be a whole number from 1 to 10000", json);
        }
        c.remaining = c.bt;
    }

    int quantum = 0;
    if (algorithm == "rr") {
        if (!readInt(quantum, 1, MAX_TIME)) {
            return reportError("Time quantum must be a whole number from 1 to 10000", json);
        }
    }

    // The whole input is sent at once, so extra values are a mistake
    string extra;
    if (cin >> extra) return reportError("Too many input values", json);

    scheduleProcesses(algorithm, processes, quantum, json);
    return 0;
}

int main(int argc, char* argv[]) {
    if (argc == 2 && string(argv[1]) == "--json") return runJSON();
    if (argc != 1) return reportError("Usage: scheduler [--json]", false);

    runConsole();
    return 0;
}