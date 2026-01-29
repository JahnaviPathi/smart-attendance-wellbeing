from flask import Flask, request, jsonify
from flask_cors import CORS
import mysql.connector
from mysql.connector import Error
import base64
import cv2
import numpy as np
import os
import time
import random

app = Flask(__name__)
CORS(app)

# 1. MySQL Database Configuration
def get_db_connection():
    return mysql.connector.connect(
        host="localhost",
        user="root",
        password="root123",
        database="smart_attendance"
    )


# 2. Folder to store student images physically
UPLOAD_FOLDER = 'captured_images'
if not os.path.exists(UPLOAD_FOLDER):
    os.makedirs(UPLOAD_FOLDER)

# Load OpenCV's face detector
face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + 'haarcascade_frontalface_default.xml')


@app.route('/register', methods=['POST'])
def register():
    data = request.json
    email = data.get('email')
    conn = None

    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("SELECT email FROM users WHERE email = %s", (email,))
        if cursor.fetchone():
            return jsonify({
                "message": "User already registered. Please login.",
                "already_exists": True
            }), 409

        query = """INSERT INTO users (name, roll, email, class, password)
                   VALUES (%s, %s, %s, %s, %s)"""
        values = (data['name'], data['roll'], data['email'], data['class'], data['password'])
        cursor.execute(query, values)

        conn.commit()
        return jsonify({"message": "User registered successfully"}), 201

    except Exception as e:
        print(e)
        return jsonify({"error": str(e)}), 500

    finally:
        if conn and conn.is_connected():
            cursor.close()
            conn.close()

@app.route('/login', methods=['POST'])
def login():
    data = request.json
    email = data.get('email')
    password = data.get('pass')
    conn = None

    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            "SELECT * FROM users WHERE email = %s AND password = %s",
            (email, password)
        )
        user = cursor.fetchone()

        if user:
            return jsonify({"message": "Login successful"}), 200
        return jsonify({"message": "Invalid credentials"}), 401

    except Exception as e:
        print(e)
        return jsonify({"error": str(e)}), 500

    finally:
        if conn and conn.is_connected():
            cursor.close()
            conn.close()


@app.route('/upload_face', methods=['POST'])
def upload_face():
    try:
        data = request.json
        email = data.get('email')
        image_data = data['image'].split(",")[1]
        
        # Generate filename using timestamp to avoid overwriting
        timestamp = int(time.time())
        img_filename = f"{UPLOAD_FOLDER}/{email.replace('@','_')}_{timestamp}.jpg"
        
        with open(img_filename, "wb") as fh:
            fh.write(base64.b64decode(image_data))
        
        # Decode image for facial detection
        img_bytes = base64.b64decode(image_data)
        np_img = np.frombuffer(img_bytes, np.uint8)
        img = cv2.imdecode(np_img, cv2.IMREAD_COLOR)
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        faces = face_cascade.detectMultiScale(gray, 1.1, 4)

        if len(faces) == 0:
            return jsonify({"error": "No face detected clearly"}), 400

        # Emotion detection simulation
        emotions = ["Neutral", "Happy", "Sad", "Angry"]
        detected_emotion = random.choice(emotions) 

        # Store initial record in MySQL (Pending Quiz)
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        
        # Get name and roll from users table to associate with history
        cursor.execute("SELECT name, roll FROM users WHERE email = %s", (email,))
        user_info = cursor.fetchone()

        if not user_info:
            return jsonify({"error": "User not found"}), 404

        # CHANGE: Updated 'history' to 'stress_history' to match your MySQL table
        query = """INSERT INTO stress_history (email, name, roll, emotion, stress_level, score) 
                   VALUES (%s, %s, %s, %s, %s, %s)"""
        # Note: Using 'score' column as per your MySQL schema screenshot
        values = (email, user_info['name'], user_info['roll'], detected_emotion, "Waiting for Quiz...", 0)
        cursor.execute(query, values)
        
        conn.commit()
        return jsonify({"emotion": detected_emotion}), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        if 'conn' in locals() and conn.is_connected():
            cursor.close()
            conn.close()

@app.route('/calculate_stress', methods=['POST'])
def calculate_stress():
    try:
        data = request.json
        email = data.get('email')
        answers = data.get('answers')

        # Logic for stress level prediction
        total_score = sum([int(a) for a in answers])
        if total_score >= 12:
            predicted_level = "High"
        elif total_score >= 7:
            predicted_level = "Medium"
        else:
            predicted_level = "Low"

        # Update the latest history record for this user in MySQL
        conn = get_db_connection()
        cursor = conn.cursor()
        
        # CHANGE: Updated 'history' to 'stress_history' and 'feedback' to 'score'
        query = """UPDATE stress_history SET stress_level = %s, score = %s 
                   WHERE email = %s ORDER BY id DESC LIMIT 1"""
        cursor.execute(query, (predicted_level, total_score, email))
        
        conn.commit()
        return jsonify({"final_stress": predicted_level}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        if 'conn' in locals() and conn.is_connected():
            cursor.close()
            conn.close()

@app.route('/dashboard', methods=['GET'])
def get_dashboard():
    email = request.args.get('email')
    try:
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        
        # CHANGE: Updated 'history' to 'stress_history' and columns to match your schema
        cursor.execute("SELECT name, roll, emotion, stress_level, score FROM stress_history WHERE email = %s ORDER BY id DESC", (email,))
        student_history = cursor.fetchall()
        
        return jsonify(student_history), 200
    except Error as e:
        return jsonify({"error": str(e)}), 500
    finally:
        if 'conn' in locals() and conn.is_connected():
            cursor.close()
            conn.close()

if __name__ == '__main__':
    app.run(debug=True, port=5000)