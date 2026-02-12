import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'; // For Draco compressed models

// --- Constants & Configuration ---
const APP_CONFIG = {
    GALLERY: {
        FLOOR_COLOR: 0x1a1a1a,
        WALL_COLOR: 0x2a2a2a,
        PEDESTAL_COLOR: 0x3a3a3a,
        AMBIENT_LIGHT_COLOR: 0x404040,
        AMBIENT_LIGHT_INTENSITY: 0.8, // Increased for better visibility
        SPOTLIGHT_COLOR: 0x87ceeb, // Sky blue
        SPOTLIGHT_INTENSITY: 80, // Increased
        SPOTLIGHT_DISTANCE: 25, // Increased range
    },
    CAMERA: {
        FOV: 75,
        NEAR: 0.1,
        FAR: 1000,
        INITIAL_POSITION: new THREE.Vector3(0, 3, 15), // Slightly higher and further back
    },
    CONTROLS: {
        DAMPING_FACTOR: 0.05,
        MIN_DISTANCE: 3,
        MAX_DISTANCE: 30,
        MAX_POLAR_ANGLE: Math.PI / 2 - 0.1, // Prevent looking exactly flat
    },
    DEFAULT_SPHERE: {
        RADIUS: 1.5,
        SEGMENTS: 32,
        COLOR: 0x00ffff, // Cyan
        METALNESS: 0.9,
        ROUGHNESS: 0.1,
        CLEARCOAT: 1.0,
        CLEARCOAT_ROUGHNESS: 0.1,
        TRANSMISSION: 0.8,
        REFLECTIVITY: 0.5,
        IRIDESCENCE: 1.0,
        IRIDESCENCE_IOR: 1.3,
        IRIDESCENCE_THICKNESS_RANGE: [100, 400],
        PEDESTAL_OFFSET: new THREE.Vector3(0, 1.5 + 0.25, -15), // Position relative to pedestal
    },
    MODEL_SETTINGS: {
        PEDESTAL_POSITION: new THREE.Vector3(0, 0.25, -15),
        INITIAL_SCALE: 3, // Initial scale for loaded models
        MAX_BOUNDING_BOX_SIZE: 8, // Max size for auto-scaling
        MAX_MODEL_ANIMATIONS: 1, // How many animations to play
    }
};

// --- Global Variables ---
let scene, camera, renderer, controls;
let gltfLoader, dracoLoader;
let interactiveArtPiece = null; // Holds the current 3D object (sphere or GLTF)
let mixer = null; // For GLTF animations

// DOM Elements
const uiOverlay = document.getElementById('ui-overlay');
const exploreButton = document.getElementById('explore-button');
const artworkInfo = document.getElementById('artwork-info');
const artworkTitle = document.getElementById('artwork-title');
const artworkDescription = document.getElementById('artwork-description');
const canvas = document.getElementById('gallery-canvas');

const settingsGear = document.getElementById('settings-gear');
const settingsPanel = document.getElementById('settings-panel');
const modelUrlInput = document.getElementById('model-url-input');
const loadModelButton = document.getElementById('load-model-button');
const closeSettingsButton = document.getElementById('close-settings-button');
const loadingIndicator = document.getElementById('loading-indicator');
const errorMessage = document.getElementById('error-message');
const exampleLinks = document.querySelectorAll('.example-link');

const clock = new THREE.Clock(); // For animation timing

// --- Initialization ---
function init() {
    setupScene();
    setupCamera();
    setupRenderer();
    setupControls();
    setupLoaders();

    createGalleryEnvironment();
    addDefaultArtPiece(); // Start with the default sphere

    addEventListeners();

    animate(); // Start the animation loop
}

function setupScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(APP_CONFIG.GALLERY.BACKGROUND_DARK); // Dark background
    // scene.add(new THREE.AxesHelper(5)); // Debug helper: show axes at origin
}

function setupCamera() {
    camera = new THREE.PerspectiveCamera(
        APP_CONFIG.CAMERA.FOV,
        window.innerWidth / window.innerHeight,
        APP_CONFIG.CAMERA.NEAR,
        APP_CONFIG.CAMERA.FAR
    );
    camera.position.copy(APP_CONFIG.CAMERA.INITIAL_POSITION);
}

function setupRenderer() {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap; // Softer shadows
}

function setupControls() {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = APP_CONFIG.CONTROLS.DAMPING_FACTOR;
    controls.screenSpacePanning = false;
    controls.minDistance = APP_CONFIG.CONTROLS.MIN_DISTANCE;
    controls.maxDistance = APP_CONFIG.CONTROLS.MAX_DISTANCE;
    controls.maxPolarAngle = APP_CONFIG.CONTROLS.MAX_POLAR_ANGLE;
}

function setupLoaders() {
    gltfLoader = new GLTFLoader();
    dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://unpkg.com/three@0.160.0/examples/jsm/libs/draco/'); // Path to Draco decoder
    gltfLoader.setDRACOLoader(dracoLoader);
}

function createGalleryEnvironment() {
    createGalleryFloor();
    createGalleryWalls();
    addGalleryLighting();
}

function createGalleryFloor() {
    const floorGeometry = new THREE.PlaneGeometry(50, 50);
    const floorMaterial = new THREE.MeshStandardMaterial({
        color: APP_CONFIG.GALLERY.FLOOR_COLOR,
        roughness: 0.8,
        metalness: 0.1
    });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.name = "GalleryFloor";
    scene.add(floor);
}

function createGalleryWalls() {
    const wallMaterial = new THREE.MeshStandardMaterial({
        color: APP_CONFIG.GALLERY.WALL_COLOR,
        roughness: 0.7,
        metalness: 0.2,
        side: THREE.DoubleSide
    });

    // Back Wall
    const backWallGeometry = new THREE.PlaneGeometry(50, 10);
    const backWall = new THREE.Mesh(backWallGeometry, wallMaterial);
    backWall.position.set(0, 5, -25);
    backWall.receiveShadow = true;
    backWall.name = "BackWall";
    scene.add(backWall);

    // Pedestal (fixed position for current art piece)
    const pedestalGeometry = new THREE.BoxGeometry(2, 0.5, 2);
    const pedestalMaterial = new THREE.MeshStandardMaterial({
        color: APP_CONFIG.GALLERY.PEDESTAL_COLOR,
        roughness: 0.6,
        metalness: 0.3
    });
    const pedestal = new THREE.Mesh(pedestalGeometry, pedestalMaterial);
    pedestal.position.copy(APP_CONFIG.MODEL_SETTINGS.PEDESTAL_POSITION);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    pedestal.name = "Pedestal";
    scene.add(pedestal);
}

function addGalleryLighting() {
    const ambientLight = new THREE.AmbientLight(
        APP_CONFIG.GALLERY.AMBIENT_LIGHT_COLOR,
        APP_CONFIG.GALLERY.AMBIENT_LIGHT_INTENSITY
    );
    scene.add(ambientLight);

    const spotlight = new THREE.SpotLight(
        APP_CONFIG.GALLERY.SPOTLIGHT_COLOR,
        APP_CONFIG.GALLERY.SPOTLIGHT_INTENSITY,
        APP_CONFIG.GALLERY.SPOTLIGHT_DISTANCE
    );
    spotlight.position.set(0, 10, -5); // Position above and slightly forward
    spotlight.target.position.copy(APP_CONFIG.MODEL_SETTINGS.PEDESTAL_POSITION); // Point at pedestal
    spotlight.angle = Math.PI / 8;
    spotlight.penumbra = 0.5; // Soft edge
    spotlight.decay = 2; // Realistic light falloff
    spotlight.castShadow = true;
    spotlight.shadow.mapSize.width = 1024;
    spotlight.shadow.mapSize.height = 1024;
    spotlight.shadow.bias = -0.0001; // Avoid shadow acne
    scene.add(spotlight);
    scene.add(spotlight.target); // Target must be added to the scene for the spotlight to work correctly

    // Optional: add a subtle HemisphereLight for more natural ambient light
    const hemisphereLight = new THREE.HemisphereLight(0xb1e1ff, 0x080820, 0.3);
    scene.add(hemisphereLight);
}

function addDefaultArtPiece() {
    removeCurrentArtPiece(); // Ensure any previous piece is removed

    const { RADIUS, SEGMENTS, COLOR, METALNESS, ROUGHNESS, CLEARCOAT, CLEARCOAT_ROUGHNESS, TRANSMISSION, REFLECTIVITY, IRIDESCENCE, IRIDESCENCE_IOR, IRIDESCENCE_THICKNESS_RANGE, PEDESTAL_OFFSET } = APP_CONFIG.DEFAULT_SPHERE;

    const geometry = new THREE.SphereGeometry(RADIUS, SEGMENTS, SEGMENTS);
    const material = new THREE.MeshPhysicalMaterial({
        color: COLOR,
        metalness: METALNESS,
        roughness: ROUGHNESS,
        clearcoat: CLEARCOAT,
        clearcoatRoughness: CLEARCOAT_ROUGHNESS,
        transmission: TRANSMISSION,
        reflectivity: REFLECTIVITY,
        iridescence: IRIDESCENCE,
        iridescenceIOR: IRIDESCENCE_IOR,
        iridescenceThicknessRange: IRIDESCENCE_THICKNESS_RANGE
    });
    const defaultSphere = new THREE.Mesh(geometry, material);
    defaultSphere.position.copy(PEDESTAL_OFFSET);
    defaultSphere.castShadow = true;
    defaultSphere.name = "Pulsar Orb";
    scene.add(defaultSphere);
    interactiveArtPiece = defaultSphere;
}

function removeCurrentArtPiece() {
    if (interactiveArtPiece) {
        // Stop any running animations
        if (mixer) {
            mixer.stopAllAction();
            mixer = null;
        }

        // Recursively dispose of geometries, materials, and textures
        interactiveArtPiece.traverse((object) => {
            if (object.isMesh) {
                if (object.geometry) {
                    object.geometry.dispose();
                }
                if (object.material) {
                    // Handle array of materials (e.g., MultiMaterial)
                    if (Array.isArray(object.material)) {
                        object.material.forEach(material => material.dispose());
                    } else {
                        object.material.dispose();
                    }
                }
            }
        });
        scene.remove(interactiveArtPiece);
        interactiveArtPiece = null;
    }
}

// --- GLTF Model Loading Function ---
async function loadCustomModel() {
    const url = modelUrlInput.value.trim();
    if (!url) {
        showError("Please enter a valid model URL (e.g., .glb or .gltf).");
        return;
    }
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
        showError("URL must start with 'http://' or 'https://'.");
        return;
    }

    removeCurrentArtPiece();
    hideError();
    showLoading();

    try {
        const gltf = await gltfLoader.loadAsync(url);
        const model = gltf.scene;

        // Reset position and scale
        model.position.copy(APP_CONFIG.MODEL_SETTINGS.PEDESTAL_POSITION);

        // Auto-scale model to fit within a reasonable size
        const bbox = new THREE.Box3().setFromObject(model);
        const size = bbox.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z);
        const scaleFactor = APP_CONFIG.MODEL_SETTINGS.MAX_BOUNDING_BOX_SIZE / maxDim;
        model.scale.setScalar(scaleFactor);
        
        // Adjust position so it sits on the pedestal, centered
        const center = bbox.getCenter(new THREE.Vector3());
        model.position.y -= (center.y * scaleFactor) - (APP_CONFIG.MODEL_SETTINGS.PEDESTAL_POSITION.y + 0.25);


        // Ensure shadows work for all parts of the model
        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                // Enable tone mapping for physically based materials
                if (child.material) {
                    child.material.toneMapped = true;
                }
            }
        });

        scene.add(model);
        interactiveArtPiece = model;
        interactiveArtPiece.name = `Custom Model: ${url.split('/').pop() || 'Unknown'}`; // Dynamic name

        // Handle animations if present
        if (gltf.animations && gltf.animations.length > 0) {
            mixer = new THREE.AnimationMixer(model);
            gltf.animations.slice(0, APP_CONFIG.MODEL_SETTINGS.MAX_MODEL_ANIMATIONS).forEach(clip => {
                const action = mixer.clipAction(clip);
                action.play();
            });
        }

        hideLoading();
        toggleSettingsPanel(); // Close settings after loading
        centerCameraOnModel(model); // Adjust camera to new model

    } catch (error) {
        console.error('Error loading GLTF model:', error);
        showError(`Failed to load model. Check URL or network: ${error.message || error}`);
        hideLoading();
        addDefaultArtPiece(); // Revert to default sphere on error
    }
}

function centerCameraOnModel(model) {
    const bbox = new THREE.Box3().setFromObject(model);
    const center = bbox.getCenter(new THREE.Vector3());
    const size = bbox.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);

    const fov = camera.fov * (Math.PI / 180);
    let cameraZ = Math.abs(maxDim / 2 / Math.tan(fov / 2)) * 1.5; // Factor of 1.5 for some padding

    // Ensure camera doesn't go too far or too close
    cameraZ = Math.max(APP_CONFIG.CONTROLS.MIN_DISTANCE, Math.min(APP_CONFIG.CONTROLS.MAX_DISTANCE, cameraZ));

    controls.target.copy(center);
    camera.position.set(center.x, center.y + maxDim / 4, center.z + cameraZ); // Position slightly above and in front
    camera.lookAt(center);
    controls.update(); // Update controls after manually changing camera position/target
}

// --- Animation Loop ---
function animate() {
    requestAnimationFrame(animate);

    const delta = clock.getDelta(); // Get time elapsed since last frame

    controls.update(); // Only required if controls.enableDamping is set to true

    // Animate the default art piece if it's the sphere
    if (interactiveArtPiece && interactiveArtPiece.name === "Pulsar Orb") {
        const time = clock.elapsedTime;
        const scale = 1 + Math.sin(time * 2) * 0.1; // Pulsating effect
        interactiveArtPiece.scale.set(scale, scale, scale);
        interactiveArtPiece.rotation.y += 0.005; // Spin slowly
    } else if (interactiveArtPiece && mixer) {
        mixer.update(delta); // Update GLTF animations
    } else if (interactiveArtPiece) {
        // For GLTF models without animations, a subtle rotation
        interactiveArtPiece.rotation.y += 0.002;
    }

    renderer.render(scene, camera);
}

// --- Event Handlers ---
function addEventListeners() {
    window.addEventListener('resize', onWindowResize, false);
    exploreButton.addEventListener('click', enterGallery);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('click', onCanvasClick);

    // Settings panel listeners
    settingsGear.addEventListener('click', toggleSettingsPanel);
    closeSettingsButton.addEventListener('click', toggleSettingsPanel);
    loadModelButton.addEventListener('click', loadCustomModel);
    modelUrlInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            loadCustomModel();
        }
    });
    exampleLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            modelUrlInput.value = e.target.dataset.url;
            loadCustomModel();
        });
    });
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function enterGallery() {
    uiOverlay.classList.add('hidden');
    // Ensure gear is visible and interactive only AFTER entering gallery
    settingsGear.style.opacity = '1';
    settingsGear.style.pointerEvents = 'auto';
    settingsGear.focus(); // Focus the gear for accessibility
}

function onPointerMove(event) {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
}

function onCanvasClick() {
    if (settingsPanel.classList.contains('hidden') && artworkInfo.classList.contains('hidden')) {
        raycaster.setFromCamera(pointer, camera);

        // Check for intersection with the current interactiveArtPiece and its children
        const intersects = interactiveArtPiece ? raycaster.intersectObject(interactiveArtPiece, true) : [];

        if (intersects.length > 0) {
            showArtworkInfo(
                interactiveArtPiece.name,
                "This dynamic piece represents a custom loaded 3D model, offering a unique perspective in our ever-evolving gallery."
            );
        }
    }
}

function showArtworkInfo(title, description) {
    artworkTitle.textContent = title;
    artworkDescription.textContent = description;
    artworkInfo.classList.remove('hidden');
    artworkInfo.focus(); // Focus for accessibility
}

window.hideArtworkInfo = function() {
    artworkInfo.classList.add('hidden');
    // Return focus to a logical element if possible, e.g., the last clicked element or canvas
    canvas.focus();
}

// --- UI State Management ---
function toggleSettingsPanel() {
    const isHidden = settingsPanel.classList.contains('hidden');
    if (isHidden) {
        settingsPanel.classList.remove('hidden');
        modelUrlInput.focus(); // Focus input when panel opens
    } else {
        settingsPanel.classList.add('hidden');
        settingsGear.focus(); // Return focus to gear when panel closes
    }
    hideError(); // Clear any error messages when toggling
    hideLoading(); // Clear loading indicator when toggling
}

function showLoading() {
    loadingIndicator.classList.remove('hidden');
    loadModelButton.disabled = true;
    modelUrlInput.disabled = true;
    errorMessage.classList.add('hidden'); // Hide error on loading
}

function hideLoading() {
    loadingIndicator.classList.add('hidden');
    loadModelButton.disabled = false;
    modelUrlInput.disabled = false;
}

function showError(message) {
    errorMessage.textContent = message;
    errorMessage.classList.remove('hidden');
    hideLoading(); // Hide loading if error occurs
    console.error("User facing error:", message); // Also log to console for debugging
}

function hideError() {
    errorMessage.classList.add('hidden');
    errorMessage.textContent = '';
}

// Start the experience
init();