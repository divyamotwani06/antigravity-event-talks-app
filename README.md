# BigQuery Release Notes Tracker & Broadcaster

A modern web application built with **Python Flask** and **Vanilla HTML/CSS/JavaScript** that aggregates, filters, and shares official Google Cloud BigQuery Release Notes.

## Features
- **Daily Aggregation:** Automatically fetches the official release notes XML feed and parses it into organized daily cards.
- **Section Parsing:** Parses compound daily release notes into individual cards representing distinct updates (e.g., Features, Changes, Deprecations).
- **Keyword Search & Filter:** Dynamically search release updates by keywords or dates, or filter updates by status badge categories.
- **Copy Utility:** Quick copy buttons to copy clean markdown content of individual release updates to the clipboard.
- **Dynamic X (Twitter) Broadcaster:** Composes tweet templates dynamically. Includes an auto-clipper to ensure characters fit safely within the 280-character limit, a circular progress visualizer, and quick links to post via X Web Intent.
- **CSV Export:** Allows exporting the currently filtered release notes feed to a local CSV file format (with UTF-8 BOM encoding for seamless Microsoft Excel compatibility).
- **Responsive Theme:** Modern dark theme utilizing glassmorphic aesthetics, Google Fonts, glowing ambient backdrops, and active micro-animations.

## Project Structure
```
├── app.py                  # Python Flask server & XML parsing engine
├── templates/
│   └── index.html          # Dashboard HTML skeleton & Tweet composer template
├── static/
│   ├── style.css           # Responsive glassmorphism styling
│   └── app.js              # State management, DOMParser, search, filters & X share logic
├── .gitignore              # Standard Python git exclusions
└── README.md               # Project documentation
```

## Setup & Running Locally

### Prerequisites
- Python 3.10+
- `pip` package manager

### Installation
1. Clone the repository:
   ```bash
   git clone https://github.com/<your-username>/antigravity-event-talks-app.git
   cd antigravity-event-talks-app
   ```
2. Install the backend dependencies:
   ```bash
   pip install flask requests
   ```
3. Run the development server:
   ```bash
   python app.py
   ```
4. Open your browser and navigate to:
   ```
   http://127.0.0.1:5000
   ```
