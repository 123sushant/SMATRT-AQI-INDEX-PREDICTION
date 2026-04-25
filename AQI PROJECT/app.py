import pandas as pd
import numpy as np
import os
from datetime import datetime, timedelta
from flask import Flask, jsonify, send_from_directory, request, redirect, session, url_for
from tensorflow.keras.models import load_model
import joblib

app = Flask(__name__, static_folder="static", static_url_path="")
app.secret_key = "aqi-dashboard-secret"

model = load_model("aqi_lstm_model.h5")
scaler = joblib.load("aqi_scaler.pkl")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CSV_PATH = os.path.join(BASE_DIR, "aqi_data_pune_2017_to_2024.csv")
WINDOW_SIZE = 60
LOGIN_USERNAME = "sushant"
LOGIN_PASSWORD = "sushant"
PUBLIC_STATIC_FILES = {"login.html", "login-react.html"}

YOGA_LIBRARY = {
    "surya_namaskar": {
        "name": "Surya Namaskar",
        "image": "/images/surya-namaskar.svg",
        "benefit": "A gentle full-body flow for cleaner-air days and low-pollution mornings."
    },
    "anulom_vilom": {
        "name": "Anulom Vilom",
        "image": "/images/anulom-vilom.svg",
        "benefit": "A calm alternate-nostril breathing practice that supports relaxed breathing."
    },
    "kapalbhati": {
        "name": "Kapalbhati",
        "image": "/images/kapalbhati.svg",
        "benefit": "A short energizing breathing routine that should be kept gentle and skipped if you feel breathless."
    },
    "bhastrika": {
        "name": "Bhastrika",
        "image": "/images/bhastrika.svg",
        "benefit": "A stronger breathing exercise best reserved for moderate conditions and short sessions."
    },
    "deep_breathing": {
        "name": "Deep Belly Breathing",
        "image": "/images/deep-breathing.svg",
        "benefit": "A low-intensity indoor breathing practice for polluted days or recovery."
    }
}


def is_authenticated():
    return session.get("authenticated") is True


@app.before_request
def require_login():
    if is_authenticated():
        return None

    if request.endpoint == "login":
        return None

    if request.endpoint == "static":
        filename = request.path.lstrip("/")
        if filename in PUBLIC_STATIC_FILES:
            return None

    if request.path.startswith("/api/"):
        return jsonify({"error": "Unauthorized"}), 401

    return redirect(url_for("login"))


def load_data():
    df = pd.read_csv(CSV_PATH)
    df["DateTime"] = pd.to_datetime(df["Date"], errors="coerce")
    df = df.dropna(subset=["DateTime"])
    df = df.sort_values("DateTime")
    df["AQI"] = pd.to_numeric(df["AQI"], errors="coerce")
    df = df.dropna(subset=["AQI"])
    return df


def get_age_profile(age):
    age = max(1, int(age))

    if age <= 18:
        return {"age": age, "group_key": "child", "group_label": "Child / Teen (1-18)"}

    if age <= 59:
        return {"age": age, "group_key": "adult", "group_label": "Adult (19-59)"}

    return {"age": age, "group_key": "senior", "group_label": "Older Adult (60+)"}


def get_session_profile():
    profile = get_age_profile(session.get("age", 18))
    profile["username"] = session.get("username", LOGIN_USERNAME)
    return profile


def get_yoga_items(keys):
    return [YOGA_LIBRARY[key] for key in keys]


def get_precautions(aqi, age):
    aqi = float(aqi)
    age_profile = get_age_profile(age)
    age_group = age_profile["group_key"]

    if aqi <= 50:
        response = {
            "category": "Good",
            "message": "Air quality is healthy for normal daily activity.",
            "general_precautions": [
                "Outdoor activity is generally fine, but avoid very dusty roads and heavy traffic corridors.",
                "Stay hydrated and keep school or exercise breaks regular during hot weather.",
                "If anyone already has asthma, keep rescue medication available as part of the usual routine."
            ],
            "home_actions": [
                "Ventilate rooms during cleaner parts of the day.",
                "Use this time for walks, light play, or normal commuting."
            ],
            "symptom_watch": [
                "Watch for coughing, unusual wheezing, chest tightness, or unusual tiredness during activity."
            ],
            "yoga_recommendations": get_yoga_items(["surya_namaskar", "anulom_vilom"])
        }
    elif aqi <= 100:
        response = {
            "category": "Moderate",
            "message": "Air quality is acceptable, but unusually sensitive people should ease intensity.",
            "general_precautions": [
                "Sensitive people should shorten prolonged or intense outdoor exercise.",
                "Plan outdoor time away from busy roads when possible.",
                "Take breaks if coughing, throat irritation, or shortness of breath begins."
            ],
            "home_actions": [
                "Check the AQI before sports practice, walking, or long commutes.",
                "Shift workouts indoors if symptoms appear."
            ],
            "symptom_watch": [
                "Watch for cough, throat irritation, burning eyes, or reduced exercise tolerance."
            ],
            "yoga_recommendations": get_yoga_items(["anulom_vilom", "surya_namaskar"])
        }
    elif aqi <= 150:
        response = {
            "category": "Unhealthy for Sensitive Groups",
            "message": "Sensitive groups should reduce exposure and strenuous outdoor activity.",
            "general_precautions": [
                "Reduce prolonged or heavy exertion outdoors, especially for sensitive groups.",
                "Wear a well-fitted mask outdoors if exposure cannot be avoided.",
                "Move sports, jogging, and play sessions indoors where possible.",
                "Keep windows closed during peak traffic or dusty periods and use cleaner indoor air if available."
            ],
            "home_actions": [
                "Run a fan with a clean filter or an air purifier in the main room.",
                "Schedule essential outdoor tasks for the shortest practical time."
            ],
            "symptom_watch": [
                "Stop activity if wheezing, repeated coughing, chest tightness, dizziness, or unusual fatigue appears."
            ],
            "yoga_recommendations": get_yoga_items(["anulom_vilom", "deep_breathing"])
        }
    elif aqi <= 200:
        response = {
            "category": "Unhealthy",
            "message": "Everyone should limit exposure, and sensitive groups should be especially cautious.",
            "general_precautions": [
                "Avoid strenuous outdoor activity and keep outdoor exposure short.",
                "Use an N95-style mask outdoors if you must go out.",
                "Create a cleaner indoor room with closed windows and filtered air if possible.",
                "Avoid outdoor sports, running, and long walks until the AQI improves."
            ],
            "home_actions": [
                "Keep schoolwork, exercise, and relaxation activities indoors.",
                "Delay non-essential outdoor travel when the air feels smoky or dusty."
            ],
            "symptom_watch": [
                "If breathing becomes difficult, chest pain develops, or dizziness is persistent, seek urgent medical help."
            ],
            "yoga_recommendations": get_yoga_items(["deep_breathing", "anulom_vilom"])
        }
    elif aqi <= 300:
        response = {
            "category": "Very Unhealthy",
            "message": "Health warnings apply to everyone, so outdoor exposure should be minimized.",
            "general_precautions": [
                "Stay indoors as much as possible.",
                "Avoid outdoor exercise, outdoor school games, and non-essential travel.",
                "Use a mask for any necessary outdoor trip and return indoors quickly.",
                "Keep indoor air cleaner with closed windows and filtration if available."
            ],
            "home_actions": [
                "Use one clean-air room for children or older family members.",
                "Postpone gatherings or exercise sessions that need outdoor air."
            ],
            "symptom_watch": [
                "Persistent cough, heavy breathing, chest discomfort, or confusion needs medical attention quickly."
            ],
            "yoga_recommendations": get_yoga_items(["deep_breathing", "anulom_vilom"])
        }
    else:
        response = {
            "category": "Hazardous",
            "message": "Emergency-level pollution. Stay indoors and avoid outdoor exposure.",
            "general_precautions": [
                "Stay indoors except for urgent needs.",
                "Keep windows and doors closed and use filtered air if possible.",
                "Do not do outdoor exercise, school play, or unnecessary travel.",
                "Use a high-quality mask if you must go outside."
            ],
            "home_actions": [
                "Keep children and older adults in the cleanest indoor room available.",
                "Contact a clinician promptly if a person with breathing or heart disease worsens."
            ],
            "symptom_watch": [
                "Severe breathlessness, blue lips, chest pain, or confusion should be treated as emergency symptoms."
            ],
            "yoga_recommendations": get_yoga_items(["deep_breathing"])
        }

    age_precautions = {
        "child": [
            "Children and teens should reduce outdoor play earlier than adults when AQI rises.",
            "At AQI above 100, keep outdoor activity shorter and switch to indoor games if coughing or tiredness starts.",
            "At AQI above 150, move sports practice, outdoor games, and long outdoor breaks indoors as much as possible."
        ],
        "adult": [
            "Reduce jogging, cycling, outdoor gym warmups, and long commutes on high-AQI days.",
            "Use a mask if you must travel or work outside when AQI is above 100.",
            "At AQI above 150, prioritize indoor exercise and shorter outdoor errands."
        ],
        "senior": [
            "Older adults should take precautions earlier because they are more vulnerable to polluted air.",
            "At AQI above 100, keep outdoor time brief and avoid heavy walking or stair-heavy trips outdoors.",
            "Keep regular medicines, inhalers, and a phone nearby if breathlessness or chest discomfort is a concern."
        ]
    }

    response["age_profile"] = age_profile
    response["age_precautions"] = age_precautions[age_group]
    response["clinical_note"] = (
        "General safety guidance only. If someone has asthma, COPD, heart disease, or repeated symptoms, "
        "follow their care plan and contact a clinician when symptoms worsen."
    )
    return response


def forecast_next_7_days():
    df = load_data()

    aqi_values = df["AQI"].values.reshape(-1, 1)
    aqi_scaled = scaler.transform(aqi_values)

    last_seq = aqi_scaled[-WINDOW_SIZE:].reshape(1, WINDOW_SIZE, 1)

    forecast_scaled = []
    seq = last_seq.copy()

    for _ in range(7):
        pred = model.predict(seq, verbose=0)[0][0]
        forecast_scaled.append(pred)
        seq = np.append(seq[:, 1:, :], [[[pred]]], axis=1)

    forecast = scaler.inverse_transform(np.array(forecast_scaled).reshape(-1, 1)).flatten()

    current_aqi = float(df.iloc[-1]["AQI"])
    current_date = datetime.now().strftime("%Y-%m-%d")
    recent_history = df.tail(7).copy()
    last_7_avg = round(float(recent_history["AQI"].mean()), 2)

    today = datetime.now().date()
    dates = [(today + timedelta(days=i)).isoformat() for i in range(1, 8)]

    forecast_list = []
    for d, val in zip(dates, forecast):
        forecast_list.append({"date": d, "aqi": round(float(val), 2)})

    return {
        "current": {"date": current_date, "aqi": round(current_aqi, 2)},
        "forecast": forecast_list,
        "history": {
            "last_7_days": [
                {"date": row["DateTime"].date().isoformat(), "aqi": round(float(row["AQI"]), 2)}
                for _, row in recent_history.iterrows()
            ],
            "average_aqi": last_7_avg
        },
        "profile": get_session_profile()
    }


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        username = request.form.get("username", "").strip()
        password = request.form.get("password", "").strip()
        age = request.form.get("age", "").strip()

        if username == LOGIN_USERNAME and password == LOGIN_PASSWORD and age.isdigit():
            age_int = int(age)
            if 1 <= age_int <= 120:
                session["authenticated"] = True
                session["username"] = username
                session["age"] = age_int
                return redirect(url_for("index"))

        return redirect(url_for("login", error="1"))

    if is_authenticated():
        return redirect(url_for("index"))

    return send_from_directory("static", "login-react.html")


@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("login"))


@app.route("/api/predictions")
def api_predictions():
    return jsonify(forecast_next_7_days())


@app.route("/api/precautions")
def api_precautions():
    df = load_data()
    current_aqi = float(df.iloc[-1]["AQI"])

    info = get_precautions(current_aqi, session.get("age", 18))

    return jsonify({
        "aqi": current_aqi,
        "category": info["category"],
        "message": info["message"],
        "general_precautions": info["general_precautions"],
        "age_precautions": info["age_precautions"],
        "home_actions": info["home_actions"],
        "symptom_watch": info["symptom_watch"],
        "clinical_note": info["clinical_note"],
        "yoga_recommendations": info["yoga_recommendations"],
        "age_profile": info["age_profile"]
    })


@app.route("/")
def index():
    return send_from_directory("static", "index.html")


@app.route("/precautions")
def precautions_page():
    return send_from_directory("static", "precautions.html")


if __name__ == "__main__":
    print("Model loaded. Running server...")
    app.run(debug=True, port=5000)
