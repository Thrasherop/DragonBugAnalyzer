// main.js
// Handles interaction with the backend and renders 3D plots using Plotly.

document.addEventListener("DOMContentLoaded", () => {
  // Grab DOM elements
  const selectElem = document.getElementById("datasetSelect");
  const plotButton = document.getElementById("plotBtn");
  const clearButton = document.getElementById("clearBtn");
  const removeButton = document.getElementById("removeBtn");
  const sphereButton = document.getElementById("sphereBtn");
  const sphereXInput = document.getElementById("sphereX");
  const sphereYInput = document.getElementById("sphereY");
  const sphereZInput = document.getElementById("sphereZ");
  const plotDiv = document.getElementById("plot");

  // State variables
  let traces = [];        // Array of dataset traces currently displayed
  let allZ = [];          // Collect vertical values (dataset Y) for potential use
  let colorIndex = 0;     // Index into colour palette
  let sphereTrace = null; // Current sphere overlay trace

  // Colour palette for differentiating datasets
  const colours = [
    "#ff4b5c", "#4bd5ff", "#7cff4b", "#ffb34b", "#d44bff",
    "#4bffde", "#ffd84b", "#ff4bb1", "#58d68d", "#5dade2"
  ];

  // Base layout describing the axes. Map dataset axes to Plotly axes:
  // X axis ↦ dataset X (left-right), Y axis ↦ dataset Z (front-back), Z axis ↦ dataset Y (vertical).
  const baseLayout = {
    title: "Ender Dragon Perch 3D Visualization",
    paper_bgcolor: "#111",
    plot_bgcolor: "#111",
    font: { color: "#eee" },
    scene: {
      xaxis: { title: "X", backgroundcolor: "#111", gridcolor: "#444", zerolinecolor: "#777" },
      yaxis: { title: "Z", backgroundcolor: "#111", gridcolor: "#444", zerolinecolor: "#777" },
      zaxis: { title: "Y", backgroundcolor: "#111", gridcolor: "#444", zerolinecolor: "#777" },
      aspectmode: "cube"
    },
    margin: { l: 0, r: 0, t: 40, b: 0 }
  };

  /**
   * Populate the dataset selection box by requesting available datasets from
   * the backend. Clears existing options and inserts new ones.
   */
  async function populateDatasets() {
    try {
      const response = await fetch('/datasets');
      if (!response.ok) {
        throw new Error(`Failed to fetch datasets list: ${response.statusText}`);
      }
      const files = await response.json();
      selectElem.innerHTML = '';
      if (Array.isArray(files) && files.length > 0) {
        files.forEach(file => {
          const option = document.createElement('option');
          option.value = file;
          option.textContent = file;
          selectElem.appendChild(option);
        });
      } else {
        const option = document.createElement('option');
        option.disabled = true;
        option.textContent = 'No datasets found';
        selectElem.appendChild(option);
      }
    } catch (err) {
      console.error(err);
    }
  }

  /**
   * Fetch a dataset from the backend and parse numeric values.
   * Returns an array of objects {x, y, z} where fields are numbers.
   * @param {string} filename
   */
  async function fetchDataset(filename) {
    const response = await fetch(`/data/${encodeURIComponent(filename)}`);
    if (!response.ok) {
      throw new Error(`Failed to load ${filename}: ${response.statusText}`);
    }
    const json = await response.json();
    return json.map(row => {
      return {
        x: parseFloat(row.x),
        y: parseFloat(row.y),
        z: parseFloat(row.z)
      };
    }).filter(pt => Number.isFinite(pt.x) && Number.isFinite(pt.y) && Number.isFinite(pt.z));
  }

  /**
   * Build a semi‑transparent sphere trace centered at (cx, cy, cz). The
   * coordinates cx, cy, cz represent dataset coordinates (X, Y, Z respectively).
   * The radius defines the sphere's size. The returned trace is a Plotly
   * surface with low opacity.
   *
   * @param {number} cx
   * @param {number} cy
   * @param {number} cz
   * @param {number} radius
   * @param {number} thetaSegments
   * @param {number} phiSegments
   */
  function buildSphere(cx, cy, cz, radius = 1, thetaSegments = 30, phiSegments = 30) {
    const xs = [];
    const ys = [];
    const zs = [];
    for (let i = 0; i <= phiSegments; i++) {
      const phi = Math.PI * i / phiSegments;
      const rowX = [];
      const rowY = [];
      const rowZ = [];
      for (let j = 0; j <= thetaSegments; j++) {
        const theta = 2 * Math.PI * j / thetaSegments;
        // Offsets in dataset coordinate system
        const dx = radius * Math.sin(phi) * Math.cos(theta);
        const dy = radius * Math.sin(phi) * Math.sin(theta);
        const dz = radius * Math.cos(phi);
        // Map to dataset coordinates: dataset Y is vertical dimension (cy + dz)
        const datasetX = cx + dx;
        const datasetY = cy + dz;
        const datasetZ = cz + dy;
        // Map dataset to Plotly axes: x ↦ datasetX, y ↦ datasetZ, z ↦ datasetY
        rowX.push(datasetX);
        rowY.push(datasetZ);
        rowZ.push(datasetY);
      }
      xs.push(rowX);
      ys.push(rowY);
      zs.push(rowZ);
    }
    return {
      type: 'surface',
      x: xs,
      y: ys,
      z: zs,
      opacity: 0.25,
      showscale: false,
      colorscale: [[0, 'rgba(255, 165, 0, 1)'], [1, 'rgba(255, 165, 0, 1)']],
      name: 'Radius 1 sphere',
      hoverinfo: 'skip'
    };
  }

  /**
   * Redraw the plot with the current sphere (if defined) and all dataset traces.
   */
  function redrawPlot() {
    let data = [];
    if (sphereTrace) {
      data.push(sphereTrace);
    }
    if (traces.length > 0) {
      data = data.concat(traces);
    }
    Plotly.newPlot(plotDiv, data, baseLayout, { responsive: true });
  }

  // Event handler: plot selected datasets
  plotButton.addEventListener('click', async () => {
    const selected = Array.from(selectElem.selectedOptions).map(opt => opt.value);
    for (const fname of selected) {
      if (traces.some(tr => tr.name === fname)) {
        continue; // already plotted
      }
      try {
        const pts = await fetchDataset(fname);
        if (pts.length === 0) {
          console.warn(`Dataset ${fname} is empty or missing coordinates.`);
          continue;
        }
        // Map dataset coordinates: x ↦ x, y ↦ z (depth), z ↦ y (vertical)
        const xs = pts.map(p => p.x);
        const ys = pts.map(p => p.z);
        const zs = pts.map(p => p.y);
        allZ.push(...zs);
        const colour = colours[colorIndex % colours.length];
        colorIndex++;
        traces.push({
          type: 'scatter3d',
          mode: 'markers',
          x: xs,
          y: ys,
          z: zs,
          marker: {
            size: 3,
            color: colour,
            opacity: 0.85
          },
          name: fname
        });
      } catch (err) {
        console.error(err);
        alert(err.message);
      }
    }
    redrawPlot();
  });

  // Event handler: clear all plots and reset state
  clearButton.addEventListener('click', () => {
    traces = [];
    allZ = [];
    colorIndex = 0;
    sphereTrace = null;
    Plotly.newPlot(plotDiv, [], baseLayout, { responsive: true });
  });

  // Event handler: remove selected datasets from the plot
  removeButton.addEventListener('click', () => {
    const selected = Array.from(selectElem.selectedOptions).map(opt => opt.value);
    if (selected.length === 0) return;
    traces = traces.filter(tr => !selected.includes(tr.name));
    // Rebuild allZ from remaining traces
    allZ = [];
    traces.forEach(tr => {
      if (Array.isArray(tr.z)) {
        allZ.push(...tr.z);
      }
    });
    redrawPlot();
  });

  // Event handler: update sphere based on user input
  sphereButton.addEventListener('click', () => {
    const cx = parseFloat(sphereXInput.value);
    const cy = parseFloat(sphereYInput.value);
    const cz = parseFloat(sphereZInput.value);
    if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(cz)) {
      alert('Please enter valid numeric coordinates for the sphere centre.');
      return;
    }
    sphereTrace = buildSphere(cx, cy, cz);
    redrawPlot();
  });

  // Initialisation: populate datasets and draw default sphere at origin
  populateDatasets();
  sphereTrace = buildSphere(0, 0, 0);
  redrawPlot();
});