import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js'; // Per i controlli in prima persona

// --- Constants & Configuration ---
const APP_CONFIG = {
    GALLERY: {
        FLOOR_COLOR: 0x1a1a1a,
        WALL_COLOR: 0x2a2a2a,
        PEDESTAL_COLOR: 0x3a3a3a,
        AMBIENT_LIGHT_COLOR: 0x404040,
        AMBIENT_LIGHT_INTENSITY: 0.8, // Reduced ambient as we have more lights
        HEMISPHERE_LIGHT_SKY_COLOR: 0xb1e1ff,
        HEMISPHERE_LIGHT_GROUND_COLOR: 0x080820,
        HEMISPHERE_LIGHT_INTENSITY: 0.3, // Reduced hemisphere
        SPOTLIGHT_COLOR: 0x87ceeb, // Sky blue
        SPOTLIGHT_INTENSITY: 120, // Adjusted
        SPOTLIGHT_DISTANCE: 25,
        SPOTLIGHT_ANGLE: Math.PI / 8,
        SPOTLIGHT_PENUMBRA: 0.7,
        SPOTLIGHT_DECAY: 2,
        LED_STRIP_COLOR: 0x00aaff, // Blueish LED
        LED_STRIP_INTENSITY: 20, // Intensity for simulated LEDs
        FOG_COLOR: 0x101010,
        FOG_NEAR: 15,
        FOG_FAR: 50,
    },
    CAMERA: {
        FOV: 75,
        NEAR: 0.1,
        FAR: 1000,
        INITIAL_POSITION: new THREE.Vector3(0, 1.8, 8), // Standard eye-level
    },
    CONTROLS: {
        DAMPING_FACTOR: 0.05,
        MIN_DISTANCE: 3,
        MAX_DISTANCE: 30,
        MAX_POLAR_ANGLE: Math.PI / 2 - 0.1,
        MOVE_SPEED: 0.15, // Increased speed for WASD
        JUMP_HEIGHT: 0.5, // Simple jump for demonstration
    },
    DEFAULT_SPHERE: {
        RADIUS: 1.5,
        SEGMENTS: 32,
        COLOR: 0x00ffff,
        METALNESS: 0.9,
        ROUGHNESS: 0.1,
        CLEARCOAT: 1.0,
        CLEARCOAT_ROUGHNESS: 0.1,
        TRANSMISSION: 0.8,
        REFLECTIVITY: 0.5,
        IRIDESCENCE: 1.0,
        IRIDESCENCE_IOR: 1.3,
        IRIDESCENCE_THICKNESS_RANGE: [100, 400],
        PEDESTAL_OFFSET: new THREE.Vector3(0, 1.5 + 0.25, -15),
    },
    MODEL_SETTINGS: {
        PEDESTAL_POSITION: new THREE.Vector3(0, 0.25, -15),
        MAX_BOUNDING_BOX_SIZE: 8,
        MAX_MODEL_ANIMATIONS: 1,
    }
};

// --- Global Variables ---
let scene, camera, renderer, orbitControls;
let gltfLoader, dracoLoader;
let interactiveArtPiece = null;
let mixer = null;

// Lights
let ambientLight, mainSpotlight, hemisphereLight;
let ledLights = []; // Array for LED strip lights
let areLightsOn = true;

// WASD Controls variables
const keyboardState = {};
const velocity = new THREE.Vector3();
let direction = new THREE.Vector3(); // For PointerLockControls movement
let pointerLockControls; // Instance of PointerLockControls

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

const lightSwitchButton = document.getElementById('light-switch-button');

const clock = new THREE.Clock();

// --- Initialization ---
function init() {
    setupScene();
    setupCamera();
    setupRenderer();
    setupOrbitControls(); // OrbitControls will be disabled by default
    setupPointerLockControls(); // Setup PointerLockControls for WASD look
    setupLoaders();

    createGalleryEnvironment();
    addDefaultArtPiece();

    addEventListeners();

    settingsGear.classList.remove('active'); // Ensure hidden at start
    lightSwitchButton.classList.remove('active'); // Ensure hidden at start

    animate();
}

function setupScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(APP_CONFIG.GALLERY.BACKGROUND_DARK);
    scene.fog = new THREE.Fog(APP_CONFIG.GALLERY.FOG_COLOR, APP_CONFIG.GALLERY.FOG_NEAR, APP_CONFIG.GALLERY.FOG_FAR);
    // Debug helper: scene.add(new THREE.AxesHelper(5));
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
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2; // Slightly brighter exposure
}

function setupOrbitControls() {
    orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = APP_CONFIG.CONTROLS.DAMPING_FACTOR;
    orbitControls.screenSpacePanning = false;
    orbitControls.minDistance = APP_CONFIG.CONTROLS.MIN_DISTANCE;
    orbitControls.maxDistance = APP_CONFIG.CONTROLS.MAX_DISTANCE;
    orbitControls.maxPolarAngle = APP_CONFIG.CONTROLS.MAX_POLAR_ANGLE;
    orbitControls.enabled = false; // Disabled by default, WASD will be primary
    orbitControls.target.set(0, APP_CONFIG.CAMERA.INITIAL_POSITION.y, -15); // Initial target
}

function setupPointerLockControls() {
    pointerLockControls = new PointerLockControls(camera, document.body); // Attaches to document.body
    
    // Listeners for pointer lock
    const blocker = document.getElementById('ui-overlay'); // We'll use the overlay as blocker for a moment
    
    pointerLockControls.addEventListener('lock', function () {
        blocker.style.display = 'none'; // Hide the overlay when locked
        settingsPanel.classList.add('hidden'); // Ensure settings are hidden
        artworkInfo.classList.add('hidden'); // Ensure artwork info is hidden
        // Enable WASD flags
        moveForward = false;
        moveBackward = false;
        moveLeft = false;
        moveRight = false;
    });

    pointerLockControls.addEventListener('unlock', function () {
        blocker.style.display = 'flex'; // Show overlay (or a custom menu) when unlocked
        // Disable WASD flags
        moveForward = false;
        moveBackward = false;
        moveLeft = false;
        moveRight = false;
    });

    // Add controls to the scene (camera is attached implicitly)
    scene.add(pointerLockControls.getObject()); // The camera is part of pointerLockControls object
}

function setupLoaders() {
    gltfLoader = new GLTFLoader();
    dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://unpkg.com/three@0.160.0/examples/jsm/libs/draco/');
    gltfLoader.setDRACOLoader(dracoLoader);
}

function createGalleryEnvironment() {
    createGalleryFloor();
    createGalleryWalls();
    addGalleryLighting();
    addLedStrips(); // Add LED strip lights
    createSkybox(); // Add a simple skybox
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

    const wallHeight = 10;
    const wallDepth = 50;

    // Back Wall
    const backWallGeometry = new THREE.PlaneGeometry(50, wallHeight);
    const backWall = new THREE.Mesh(backWallGeometry, wallMaterial);
    backWall.position.set(0, wallHeight / 2, -wallDepth / 2);
    backWall.receiveShadow = true;
    backWall.name = "BackWall";
    scene.add(backWall);

    // Front Wall (with opening for entrance)
    const frontWallLeftGeometry = new THREE.PlaneGeometry(20, wallHeight);
    const frontWallLeft = new THREE.Mesh(frontWallLeftGeometry, wallMaterial);
    frontWallLeft.position.set(-15, wallHeight / 2, wallDepth / 2);
    frontWallLeft.receiveShadow = true;
    scene.add(frontWallLeft);

    const frontWallRightGeometry = new THREE.PlaneGeometry(20, wallHeight);
    const frontWallRight = new THREE.Mesh(frontWallRightGeometry, wallMaterial);
    frontWallRight.position.set(15, wallHeight / 2, wallDepth / 2);
    frontWallRight.receiveShadow = true;
    scene.add(frontWallRight);

    const frontWallTopGeometry = new THREE.PlaneGeometry(50, 2); // Header above entrance
    const frontWallTop = new THREE.Mesh(frontWallTopGeometry, wallMaterial);
    frontWallTop.position.set(0, wallHeight + 1, wallDepth / 2);
    frontWallTop.receiveShadow = true;
    scene.add(frontWallTop);


    // Side Walls
    const sideWallGeometry = new THREE.PlaneGeometry(wallDepth, wallHeight);
    const leftWall = new THREE.Mesh(sideWallGeometry, wallMaterial);
    leftWall.position.set(-wallDepth / 2, wallHeight / 2, 0);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.receiveShadow = true;
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(sideWallGeometry, wallMaterial);
    rightWall.position.set(wallDepth / 2, wallHeight / 2, 0);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.receiveShadow = true;
    scene.add(rightWall);

    // Ceiling (for a more enclosed look)
    const ceilingGeometry = new THREE.PlaneGeometry(50, 50);
    const ceilingMaterial = new THREE.MeshStandardMaterial({
        color: APP_CONFIG.GALLERY.FLOOR_COLOR, // Similar to floor
        roughness: 0.8,
        metalness: 0.1,
        side: THREE.DoubleSide // Important for seeing it from inside
    });
    const ceiling = new THREE.Mesh(ceilingGeometry, ceilingMaterial);
    ceiling.position.set(0, wallHeight + 2, 0); // Position above walls
    ceiling.rotation.x = Math.PI / 2;
    ceiling.receiveShadow = true;
    scene.add(ceiling);

    // Pedestal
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
    ambientLight = new THREE.AmbientLight(
        APP_CONFIG.GALLERY.AMBIENT_LIGHT_COLOR,
        APP_CONFIG.GALLERY.AMBIENT_LIGHT_INTENSITY
    );
    scene.add(ambientLight);

    mainSpotlight = new THREE.SpotLight(
        APP_CONFIG.GALLERY.SPOTLIGHT_COLOR,
        APP_CONFIG.GALLERY.SPOTLIGHT_INTENSITY,
        APP_CONFIG.GALLERY.SPOTLIGHT_DISTANCE
    );
    mainSpotlight.position.set(0, 10, -5);
    mainSpotlight.target.position.copy(APP_CONFIG.MODEL_SETTINGS.PEDESTAL_POSITION);
    mainSpotlight.angle = APP_CONFIG.GALLERY.SPOTLIGHT_ANGLE;
    mainSpotlight.penumbra = APP_CONFIG.GALLERY.SPOTLIGHT_PENUMBRA;
    mainSpotlight.decay = APP_CONFIG.GALLERY.SPOTLIGHT_DECAY;
    mainSpotlight.castShadow = true;
    mainSpotlight.shadow.mapSize.width = 1024;
    mainSpotlight.shadow.mapSize.height = 1024;
    mainSpotlight.shadow.bias = -0.0001;
    scene.add(mainSpotlight);
    scene.add(mainSpotlight.target);

    hemisphereLight = new THREE.HemisphereLight(
        APP_CONFIG.GALLERY.HEMISPHERE_LIGHT_SKY_COLOR,
        APP_CONFIG.GALLERY.HEMISPHERE_LIGHT_GROUND_COLOR,
        APP_CONFIG.GALLERY.HEMISPHERE_LIGHT_INTENSITY
    );
    scene.add(hemisphereLight);
}

function addLedStrips() {
    const ledColor = new THREE.Color(APP_CONFIG.GALLERY.LED_STRIP_COLOR);
    const ledGeometry = new THREE.SphereGeometry(0.1, 8, 8); // Small spheres for point lights
    const wallHeight = 10;
    const wallDepth = 50;

    // Top horizontal strips
    for (let i = -2; i <= 2; i++) { // 5 lights across the back wall
        const pointLight = new THREE.PointLight(ledColor, APP_CONFIG.GALLERY.LED_STRIP_INTENSITY, 10, 2);
        pointLight.position.set(i * 10, wallHeight + 1.5, -wallDepth / 2 + 0.1); // Slightly in front of wall
        scene.add(pointLight);
        ledLights.push(pointLight);

        const lightMesh = new THREE.Mesh(ledGeometry, new THREE.MeshBasicMaterial({ color: ledColor }));
        lightMesh.position.copy(pointLight.position);
        scene.add(lightMesh); // Visual representation of the LED
    }

    // Side vertical strips (example, adjust positions as needed)
    for (let i = 0; i < 3; i++) { // 3 lights per side
        const pointLightLeft = new THREE.PointLight(ledColor, APP_CONFIG.GALLERY.LED_STRIP_INTENSITY, 10, 2);
        pointLightLeft.position.set(-wallDepth / 2 + 0.1, 2 + i * 3, 0); // Along left wall
        scene.add(pointLightLeft);
        ledLights.push(pointLightLeft);

        const lightMeshLeft = new THREE.Mesh(ledGeometry, new THREE.MeshBasicMaterial({ color: ledColor }));
        lightMeshLeft.position.copy(pointLightLeft.position);
        scene.add(lightMeshLeft);
    }
}

function createSkybox() {
    const loader = new THREE.CubeTextureLoader();
    const texture = loader.load([
        'https://threejs.org/examples/textures/cube/Bridge2/posx.jpg',
        'https://threejs.org/examples/textures/cube/Bridge2/negx.jpg',
        'https://threejs.org/examples/textures/cube/Bridge2/posy.jpg',
        'https://threejs.org/examples/textures/cube/Bridge2/negy.jpg',
        'https://threejs.org/examples/textures/cube/Bridge2/posz.jpg',
        'https://threejs.org/examples/textures/cube/Bridge2/negz.jpg'
    ]);
    scene.background = texture;
}


function addDefaultArtPiece() {
    removeCurrentArtPiece();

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
        if (mixer) {
            mixer.stopAllAction();
            mixer = null;
        }

        interactiveArtPiece.traverse((object) => {
            if (object.isMesh) {
                if (object.geometry) {
                    object.geometry.dispose();
                }
                if (object.material) {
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

        model.position.copy(APP_CONFIG.MODEL_SETTINGS.PEDESTAL_POSITION);

        const bbox = new THREE.Box3().setFromObject(model);
        const size = bbox.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z);
        const scaleFactor = APP_CONFIG.MODEL_SETTINGS.MAX_BOUNDING_BOX_SIZE / maxDim;
        model.scale.setScalar(scaleFactor);
        
        const center = bbox.getCenter(new THREE.Vector3());
        model.position.y -= (center.y * scaleFactor) - (APP_CONFIG.MODEL_SETTINGS.PEDESTAL_POSITION.y + 0.25);

        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                if (child.material) {
                    child.material.toneMapped = true;
                }
            }
        });

        scene.add(model);
        interactiveArtPiece = model;
        interactiveArtPiece.name = `Custom Model: ${url.split('/').pop() || 'Unknown'}`;

        if (gltf.animations && gltf.animations.length > 0) {
            mixer = new THREE.AnimationMixer(model);
            gltf.animations.slice(0, APP_CONFIG.MODEL_SETTINGS.MAX_MODEL_ANIMATIONS).forEach(clip => {
                const action = mixer.clipAction(clip);
                action.play();
            });
        }

        hideLoading();
        toggleSettingsPanel();
        // centerCameraOnModel(model); // No need to auto-center camera in first-person mode
    } catch (error) {
        console.error('Error loading GLTF model:', error);
        showError(`Failed to load model. Check URL or network: ${error.message || error}`);
        hideLoading();
        addDefaultArtPiece();
    }
}

// Function to center camera (still useful if we want to temporarily switch to orbit or debug)
function centerCameraOnModel(model) {
    const bbox = new THREE.Box3().setFromObject(model);
    const center = bbox.getCenter(new THREE.Vector3());
    const size = bbox.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);

    const fov = camera.fov * (Math.PI / 180);
    let cameraZ = Math.abs(maxDim / 2 / Math.tan(fov / 2)) * 1.8;

    cameraZ = Math.max(APP_CONFIG.CONTROLS.MIN_DISTANCE, Math.min(APP_CONFIG.CONTROLS.MAX_DISTANCE, cameraZ));

    // orbitControls.target.copy(center); // Keep orbit controls target updated if needed
    // camera.position.set(center.x, center.y + maxDim / 3, center.z + cameraZ);
    // camera.lookAt(center);
    // orbitControls.update();
}

// --- Animation Loop ---
function animate() {
    requestAnimationFrame(animate);

    const delta = clock.getDelta();

    // Update WASD movement only if pointer lock is active
    if (pointerLockControls.isLocked === true) {
        updateWASDMovement(delta);
    } else {
        // Only update orbit controls if they are enabled and pointer lock is NOT active
        if (orbitControls.enabled) {
            orbitControls.update();
        }
    }
    
    if (mixer) {
        mixer.update(delta);
    } else if (interactiveArtPiece && interactiveArtPiece.name === "Pulsar Orb") {
        const time = clock.elapsedTime;
        const scale = 1 + Math.sin(time * 2) * 0.1;
        interactiveArtPiece.scale.set(scale, scale, scale);
        interactiveArtPiece.rotation.y += 0.005;
    } else if (interactiveArtPiece && interactiveArtPiece.isGroup) {
        interactiveArtPiece.rotation.y += 0.002;
    }

    renderer.render(scene, camera);
}

// --- WASD Movement Logic with PointerLockControls ---
function updateWASDMovement(delta) {
    const moveSpeed = APP_CONFIG.CONTROLS.MOVE_SPEED * delta * 60; // Scale speed by delta time

    velocity.x -= velocity.x * 10.0 * delta; // Deceleration
    velocity.z -= velocity.z * 10.0 * delta;

    direction.z = Number(moveForward) - Number(moveBackward);
    direction.x = Number(moveRight) - Number(moveLeft);
    direction.normalize(); // Ensure constant speed in diagonal movement

    if (moveForward || moveBackward) velocity.z -= direction.z * moveSpeed;
    if (moveLeft || moveRight) velocity.x -= direction.x * moveSpeed;

    pointerLockControls.moveRight(-velocity.x * delta); // Invert X for correct movement
    pointerLockControls.moveForward(-velocity.z * delta);
    
    // Simple ground constraint
    if (pointerLockControls.getObject().position.y !== APP_CONFIG.CAMERA.INITIAL_POSITION.y) {
        velocity.y = 0;
        pointerLockControls.getObject().position.y = APP_CONFIG.CAMERA.INITIAL_POSITION.y;
    }
}

// --- Event Handlers ---
function addEventListeners() {
    window.addEventListener('resize', onWindowResize, false);
    exploreButton.addEventListener('click', enterGallery);
    canvas.addEventListener('click', onCanvasClick); // For artwork info
    
    // Click on canvas to activate PointerLockControls
    document.addEventListener('click', function() {
        if (!settingsPanel.classList.contains('hidden') || !artworkInfo.classList.contains('hidden')) {
            // Do not request pointer lock if a panel is open
            return;
        }
        if (!pointerLockControls.isLocked) {
            pointerLockControls.lock();
            orbitControls.enabled = false; // Ensure orbit controls are off
        }
    });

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

    lightSwitchButton.addEventListener('click', toggleLights);

    window.addEventListener('keydown', onKeyDown, false);
    window.addEventListener('keyup', onKeyUp, false);
}

function onKeyDown(event) {
    if (pointerLockControls.isLocked === true) { // Only process WASD if controls are locked
        switch (event.code) {
            case 'KeyW': moveForward = true; break;
            case 'KeyS': moveBackward = true; break;
            case 'KeyA': moveLeft = true; break;
            case 'KeyD': moveRight = true; break;
            case 'Space': // Basic Jump
                if (pointerLockControls.getObject().position.y === APP_CONFIG.CAMERA.INITIAL_POSITION.y) {
                    velocity.y += APP_CONFIG.CONTROLS.JUMP_HEIGHT; // Apply upward velocity
                }
                break;
        }
    }
}

function onKeyUp(event) {
    if (pointerLockControls.isLocked === true) {
        switch (event.code) {
            case 'KeyW': moveForward = false; break;
            case 'KeyS': moveBackward = false; break;
            case 'KeyA': moveLeft = false; break;
            case 'KeyD': moveRight = false; break;
        }
    }
}


function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function enterGallery() {
    uiOverlay.classList.add('hidden');
    // Show and activate gear and light switch buttons
    settingsGear.classList.add('active');
    lightSwitchButton.classList.add('active');
    settingsGear.focus();
    
    // PointerLockControls are NOT locked by default. User needs to click canvas.
    // orbitControls.enabled = true; // No longer enable by default, rely on PointerLockControls click
}

function onCanvasClick(event) {
    // We handle pointer lock click on document directly. This is for artwork info.
    if (pointerLockControls.isLocked === true && settingsPanel.classList.contains('hidden') && artworkInfo.classList.contains('hidden')) {
        // Calculate pointer position only if pointer lock is active and clicking on scene
        const pointer = new THREE.Vector2();
        pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
        pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
        
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(pointer, camera);

        const intersects = interactiveArtPiece ? raycaster.intersectObject(interactiveArtPiece, true) : [];

        if (intersects.length > 0) {
            showArtworkInfo(
                interactiveArtPiece.name,
                "This dynamic piece represents a custom loaded 3D model, offering a unique perspective in our ever-evolving gallery. Press 'Escape' to release mouse control. Click 'Close' to hide info."
            );
            pointerLockControls.unlock(); // Temporarily unlock controls to interact with UI
        }
    }
}

function toggleLights() {
    areLightsOn = !areLightsOn;

    ambientLight.intensity = areLightsOn ? APP_CONFIG.GALLERY.AMBIENT_LIGHT_INTENSITY : 0.05;
    mainSpotlight.intensity = areLightsOn ? APP_CONFIG.GALLERY.SPOTLIGHT_INTENSITY : 0;
    hemisphereLight.intensity = areLightsOn ? APP_CONFIG.GALLERY.HEMISPHERE_LIGHT_INTENSITY : 0;

    // Toggle LED strip lights
    ledLights.forEach(light => {
        light.intensity = areLightsOn ? APP_CONFIG.GALLERY.LED_STRIP_INTENSITY : 0;
    });

    const lightIcon = lightSwitchButton.querySelector('i');
    if (areLightsOn) {
        lightIcon.classList.remove('fa-lightbulb');
        lightIcon.classList.add('fa-lightbulb-o');
        lightSwitchButton.setAttribute('aria-label', 'Turn lights off');
        scene.fog.color.set(APP_CONFIG.GALLERY.FOG_COLOR); // Fog color when lights are on
    } else {
        lightIcon.classList.remove('fa-lightbulb-o');
        lightIcon.classList.add('fa-lightbulb');
        lightSwitchButton.setAttribute('aria-label', 'Turn lights on');
        scene.fog.color.set(0x050505); // Darker fog when lights are off
    }
    // Minimal background color even when "off"
    // scene.background = areLightsOn ? new THREE.Color(APP_CONFIG.GALLERY.BACKGROUND_DARK) : new THREE.Color(0x010101);
    // If using skybox, don't change scene.background
}


// --- UI State Management ---
function toggleSettingsPanel() {
    const isHidden = settingsPanel.classList.contains('hidden');
    if (isHidden) {
        settingsPanel.classList.remove('hidden');
        modelUrlInput.focus();
        if (pointerLockControls.isLocked) {
            pointerLockControls.unlock(); // Unlock if panel opens
        }
        orbitControls.enabled = true; // Allow orbit if no pointer lock
    } else {
        settingsPanel.classList.add('hidden');
        settingsGear.focus();
        // If pointer lock was active, it will be re-locked on next canvas click
        // Otherwise, orbitControls remain enabled if desired
    }
    hideError();
    hideLoading();
}

function showLoading() {
    loadingIndicator.classList.remove('hidden');
    loadModelButton.disabled = true;
    modelUrlInput.disabled = true;
    errorMessage.classList.add('hidden');
    if (pointerLockControls.isLocked) pointerLockControls.unlock(); // Unlock during loading
    orbitControls.enabled = false;
}

function hideLoading() {
    loadingIndicator.classList.add('hidden');
    loadModelButton.disabled = false;
    modelUrlInput.disabled = false;
    // Controls will be re-enabled by user action (click to lock or toggle settings)
}

function showError(message) {
    errorMessage.textContent = message;
    errorMessage.classList.remove('hidden');
    hideLoading();
    console.error("User facing error:", message);
}

function hideError() {
    errorMessage.classList.add('hidden');
    errorMessage.textContent = '';
}

window.hideArtworkInfo = function() {
    artworkInfo.classList.add('hidden');
    canvas.focus();
    // After closing info, prompt user to click to re-lock pointer controls
    // Or automatically lock them if that's preferred flow
}

// Start the experience
init();