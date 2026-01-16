from flask import Flask, render_template, send_from_directory, jsonify
import os
import pandas as pd

"""
Flask application to serve an interactive 3D visualization of Ender Dragon perch
datasets. The app enumerates CSV files stored in the static/data directory and
exposes a small API for retrieving parsed data as JSON. The front‑end uses
Plotly.js to render 3D scatter plots for each dataset and overlays a semi‑
transparent cylinder representing the radius‑1 zone around the origin.

Usage:
  FLASK_APP=app.py flask run --reload

Files are packaged inside the static/data folder so they can be shipped with
the app. See templates/index.html and static/js/main.js for client logic.
"""

app = Flask(__name__)

# Path to the directory containing CSV datasets. These files are bundled
# alongside the application under the static/data folder.
DATA_DIR = os.path.join(app.root_path, 'static', 'data')


@app.route('/')
def index():
    """Serve the main page."""
    return render_template('index.html')


@app.route('/datasets')
def datasets():
    """Return a JSON list of available datasets."""
    # Discover all CSV files in the data directory so the front end can
    # populate its selection list. Only files ending in .csv are included.
    try:
        datasets = sorted([
            f for f in os.listdir(DATA_DIR)
            if f.lower().endswith('.csv') and os.path.isfile(os.path.join(DATA_DIR, f))
        ])
    except FileNotFoundError:
        datasets = []
    return jsonify(datasets)


@app.route('/data/<path:filename>')
def data(filename: str):
    """Return a CSV dataset as JSON records.

    The JSON format is an array of objects with keys corresponding to the
    dataset columns. Only x, y, z columns are necessary for the viewer but
    all columns are returned so the client can decide what to use.
    """
    # Sanitize the filename to avoid directory traversal. Only allow files
    # present in the DATA_DIR.
    safe_path = os.path.normpath(filename)
    file_path = os.path.join(DATA_DIR, safe_path)
    if not file_path.startswith(DATA_DIR):
        return jsonify({'error': 'Invalid file path'}), 400
    if not os.path.exists(file_path) or not file_path.lower().endswith('.csv'):
        return jsonify({'error': 'File not found'}), 404
    try:
        df = pd.read_csv(file_path)
    except Exception as exc:
        return jsonify({'error': f'Unable to read file: {exc}'}), 500
    # Convert DataFrame to records orient for easy consumption by client JS
    return jsonify(df.to_dict(orient='records'))


if __name__ == '__main__':
    # Only run the server when executed directly. Use environment variables
    # FLASK_ENV=development FLASK_APP=app.py to enable auto reload during
    # development.
    # Running in debug mode prints helpful tracebacks to the console.
    app.run(host='0.0.0.0', port=5000, debug=True)