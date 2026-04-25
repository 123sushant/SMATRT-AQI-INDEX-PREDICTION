fetch("/api/precautions")
  .then(res => {
    if (res.status === 401) {
      window.location.href = "/login";
      return null;
    }
    return res.json();
  })
  .then(data => {
    if (!data) {
      return;
    }

    document.getElementById("aqi-category").textContent = `${data.category} (AQI: ${Math.round(data.aqi)})`;

    const aqiBox = document.getElementById("aqi-value");
    aqiBox.textContent = Math.round(data.aqi);
    aqiBox.className = `aqi-value ${getAQIClass(data.aqi)}`;

    document.getElementById("aqi-message").textContent = data.message;
    document.getElementById("clinical-note").textContent = data.clinical_note;
    document.getElementById("precaution-user").textContent = "Sushant";
    document.getElementById("precaution-age-group").textContent = data.age_profile.group_label;
    document.getElementById("age-profile-note").textContent = `Your profile: age ${data.age_profile.age}, ${data.age_profile.group_label}.`;

    renderList("general-precautions", data.general_precautions);
    renderList("age-precautions", data.age_precautions);
    renderList("home-actions", data.home_actions);
    renderList("symptom-watch", data.symptom_watch);
    renderYogaCards(data.yoga_recommendations);
  });

function renderList(targetId, items) {
  const list = document.getElementById(targetId);
  list.innerHTML = "";

  items.forEach(item => {
    const li = document.createElement("li");
    li.textContent = item;
    list.appendChild(li);
  });
}

function renderYogaCards(items) {
  const grid = document.getElementById("yoga-grid");
  grid.innerHTML = "";

  items.forEach(item => {
    const card = document.createElement("article");
    card.className = "yoga-card";
    card.innerHTML = `
      <img src="${item.image}" alt="${item.name}" class="yoga-image">
      <div class="yoga-card-body">
        <h4>${item.name}</h4>
        <p>${item.benefit}</p>
      </div>
    `;
    grid.appendChild(card);
  });
}

function getAQIClass(aqi) {
  if (aqi < 100) return "good";
  if (aqi <= 120) return "elevated";
  if (aqi <= 150) return "warning";
  return "danger";
}
