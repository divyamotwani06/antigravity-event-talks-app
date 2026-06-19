import logging
import re
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request
import requests

app = Flask(__name__)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"


def parse_release_notes(xml_text):
    """
    Parses the Atom XML feed of BigQuery release notes and returns a structured list.
    """
    root = ET.fromstring(xml_text)

    # Get namespace from the root tag
    ns = ""
    if "}" in root.tag:
        ns = root.tag.split("}")[0] + "}"

    entries = []
    for entry in root.findall(f".//{ns}entry"):
        title_elem = entry.find(f"{ns}title")
        id_elem = entry.find(f"{ns}id")
        updated_elem = entry.find(f"{ns}updated")
        link_elem = entry.find(f"{ns}link")
        content_elem = entry.find(f"{ns}content")

        # Extract values safely
        title = title_elem.text.strip() if title_elem is not None and title_elem.text else "No Date"
        entry_id = id_elem.text.strip() if id_elem is not None and id_elem.text else ""
        updated = updated_elem.text.strip() if updated_elem is not None and updated_elem.text else ""

        # Link is in href attribute
        link = ""
        if link_elem is not None and "href" in link_elem.attrib:
            link = link_elem.attrib["href"]

        # Content contains the HTML body
        content_html = content_elem.text if content_elem is not None else ""

        entries.append({
            "id": entry_id,
            "title": title,
            "updated": updated,
            "link": link,
            "content": content_html
        })

    return entries


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/release-notes")
def get_release_notes():
    try:
        # Force refresh by bypassing local cache if requested
        bypass_cache = request.args.get("refresh", "false").lower() == "true"
        
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
        
        # Add a cache-busting param if we want to bypass server/intermediate caches
        url = FEED_URL
        if bypass_cache:
            url += "?nocache=1"
            
        logger.info(f"Fetching release notes from {url}")
        response = requests.get(url, headers=headers, timeout=15)
        response.raise_for_status()
        
        entries = parse_release_notes(response.text)
        return jsonify({
            "success": True,
            "count": len(entries),
            "entries": entries
        })
    except Exception as e:
        logger.error(f"Error fetching release notes: {e}", exc_info=True)
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
