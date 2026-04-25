import pandas as pd
import numpy as np
import datetime
from sklearn.preprocessing import MinMaxScaler
from tensorflow.keras.models import Sequential
from tensorflow.keras.layers import LSTM, Dense, Dropout
import matplotlib.pyplot as plt
import joblib

# Prepare your data
df2 = pd.read_csv('C:/Users/91883/OneDrive/Desktop/AQI PROJECT/aqi_data_pune_2017_to_2024.csv')
df2['DateTime'] = pd.to_datetime(df2['Date'], errors='coerce')
df2 = df2.dropna(subset=['DateTime'])
df2 = df2[['DateTime', 'AQI']]
df2['AQI'] = pd.to_numeric(df2['AQI'], errors='coerce')
df2 = df2.sort_values('DateTime').dropna(subset=['AQI'])

# Use only AQI values
aqi_values = df2['AQI'].values.reshape(-1,1)

# Scale data
scaler = MinMaxScaler(feature_range=(0,1))
aqi_scaled = scaler.fit_transform(aqi_values)

# Create sequences
window_size = 60
X, y = [], []
for i in range(window_size, len(aqi_scaled)):
    X.append(aqi_scaled[i-window_size:i,0])
    y.append(aqi_scaled[i,0])
X, y = np.array(X), np.array(y)
X = X.reshape((X.shape[0], X.shape[1], 1))

# Train-test split
split = int(len(X)*0.95)
X_train, X_test = X[:split], X[split:]
y_train, y_test = y[:split], y[split:]

# Build LSTM model
model = Sequential()
model.add(LSTM(128, return_sequences=True, input_shape=(X_train.shape[1],1)))
model.add(Dropout(0.2))
model.add(LSTM(64))
model.add(Dropout(0.2))
model.add(Dense(32, activation='relu'))
model.add(Dense(1))
model.compile(optimizer='adam', loss='mean_squared_error')

# Train model
model.fit(X_train, y_train, epochs=50, batch_size=32,
          validation_data=(X_test, y_test), verbose=1)

# ✅ Save model & scaler
model.save("aqi_lstm_model.h5")
joblib.dump(scaler, "aqi_scaler.pkl")

# Forecast next 7 days
last_seq = aqi_scaled[-window_size:].reshape(1, window_size, 1)
forecast_scaled = []
seq = last_seq.copy()
for _ in range(7):
    pred = model.predict(seq, verbose=0)[0][0]
    forecast_scaled.append(pred)
    seq = np.append(seq[:,1:,:], [[[pred]]], axis=1)

forecast_aqi = scaler.inverse_transform(np.array(forecast_scaled).reshape(-1,1)).flatten()

# Future dates
today = pd.Timestamp.today().date()
future_dates = [today + datetime.timedelta(days=i) for i in range(1,8)]

# Display results
pred_daily = pd.DataFrame({'date': future_dates, 'predicted_daily_aqi': forecast_aqi})
print(pred_daily)

# Plot
plt.figure(figsize=(10,5))
plt.plot(pred_daily['date'], pred_daily['predicted_daily_aqi'], marker='o', color='b', label='Predicted AQI')
plt.title('Predicted AQI for Next 7 Days')
plt.xlabel('Date')
plt.ylabel('AQI')
plt.xticks(rotation=45)
plt.grid(True)
plt.legend()
plt.tight_layout()
plt.show()

