/* =====================================================================
           CONFIGURAÇÕES GLOBAIS E DADOS DOS CARROS
        ====================================================================== */
        const CAR_PRESETS = [
            {
                id: 'falcao',
                name: 'POLÍCIA 93.1',
                color: 0x55a9ed,
                accent: 0xf0823e,
                hex: '#55a9ed',
                image: 'assets/police-car-reference.jpeg',
                maxSpeed: 56,
                accel: 30,
                handling: 2.35,
                stats: { vel: 85, acc: 82, ctrl: 92 }
            },
            {
                id: 'sol',
                name: 'SOL DE MACEIÓ',
                color: 0xf97316, // Laranja
                accent: 0xfbbf24,
                hex: '#f97316',
                image: 'assets/sol-reference.jpeg',
                maxSpeed: 60,
                accel: 28,
                handling: 2.1,
                stats: { vel: 95, acc: 78, ctrl: 78 }
            },
            {
                id: 'roxo',
                name: 'TROVÃO ROXO',
                color: 0xa855f7, // Roxo
                accent: 0xe879f9,
                hex: '#a855f7',
                image: 'assets/trovao-reference.jpeg',
                maxSpeed: 58,
                accel: 34,
                handling: 2.25,
                stats: { vel: 88, acc: 95, ctrl: 85 }
            }
        ];

        let TRACK_WIDTH = 22;
        let HALF_WIDTH = TRACK_WIDTH / 2;

        let selectedCarIndex = 0;
        let selectedLaps = 3;
        let selectedQuality = 'medium';
        let selectedTrack = 'canyon';

        let gameState = 'home'; // 'home' | 'menu' | 'loading' | 'countdown' | 'racing' | 'paused' | 'finished'
        let raceTime = 0;
        let countdownTimer = 0;
        let lastCountdownInt = 4;

        /* =====================================================================
           SISTEMA DE ÁUDIO PROCEDURAL (Web Audio API)
        ====================================================================== */
        class SoundEngine {
            constructor() {
                this.ctx = null;
                this.muted = false;
                this.volume = 1;
                this.musicVolume = 1;
                this.masterGain = null;
                this.engineOsc = null;
                this.engineSub = null;
                this.engineGain = null;
                this.nitroOsc = null;
                this.nitroGain = null;
                this.initialized = false;
                this.nextBeatTime = 0;
                this.musicStep = 0;
            }

            init() {
                if (this.initialized) {
                    if (this.ctx && this.ctx.state === 'suspended') {
                        this.ctx.resume().catch(error => console.warn('Não foi possível ativar o som:', error));
                    }
                    return;
                }
                try {
                    const AudioCtx = window.AudioContext || window.webkitAudioContext;
                    this.ctx = new AudioCtx();
                    this.masterGain = this.ctx.createGain();
                    this.masterGain.gain.value = this.muted ? 0 : this.volume;
                    this.masterGain.connect(this.ctx.destination);

                    // Oscilador principal do motor
                    this.engineOsc = this.ctx.createOscillator();
                    this.engineOsc.type = 'sawtooth';
                    this.engineSub = this.ctx.createOscillator();
                    this.engineSub.type = 'triangle';

                    const filter = this.ctx.createBiquadFilter();
                    filter.type = 'lowpass';
                    filter.frequency.value = 420;

                    this.engineGain = this.ctx.createGain();
                    this.engineGain.gain.value = 0;

                    this.engineOsc.connect(filter);
                    this.engineSub.connect(filter);
                    filter.connect(this.engineGain);
                    this.engineGain.connect(this.masterGain);

                    this.engineOsc.start();
                    this.engineSub.start();

                    // Oscilador do Nitro
                    this.nitroOsc = this.ctx.createOscillator();
                    this.nitroOsc.type = 'square';
                    this.nitroGain = this.ctx.createGain();
                    this.nitroGain.gain.value = 0;

                    const nitroFilter = this.ctx.createBiquadFilter();
                    nitroFilter.type = 'bandpass';
                    nitroFilter.frequency.value = 900;

                    this.nitroOsc.connect(nitroFilter);
                    nitroFilter.connect(this.nitroGain);
                    this.nitroGain.connect(this.masterGain);
                    this.nitroOsc.start();

                    this.initialized = true;
                } catch (e) {
                    console.warn('Web Audio API não disponível:', e);
                }
            }

            updateEngine(speedRatio, isNitro, active) {
                if (!this.initialized || !this.ctx) return;
                const now = this.ctx.currentTime;
                if (this.muted || !active) {
                    this.engineGain.gain.setTargetAtTime(0, now, 0.08);
                    this.nitroGain.gain.setTargetAtTime(0, now, 0.08);
                    return;
                }
                const clamped = Math.max(0, Math.min(1.4, speedRatio));
                const baseFreq = 55 + clamped * 145;
                this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.05);
                this.engineSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
                this.engineGain.gain.setTargetAtTime(0.06 + clamped * 0.06, now, 0.05);

                if (isNitro) {
                    this.nitroOsc.frequency.setTargetAtTime(220 + clamped * 180, now, 0.05);
                    this.nitroGain.gain.setTargetAtTime(0.045, now, 0.05);
                } else {
                    this.nitroGain.gain.setTargetAtTime(0, now, 0.06);
                }
            }

            playBeep(freq = 440, duration = 0.16, type = 'sine', vol = 0.15) {
                if (this.muted || !this.ctx) return;
                const now = this.ctx.currentTime;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.type = type;
                osc.frequency.setValueAtTime(freq, now);
                gain.gain.setValueAtTime(vol, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
                osc.connect(gain);
                gain.connect(this.masterGain);
                osc.start(now);
                osc.stop(now + duration);
            }

            playBoostPickup() {
                this.playBeep(660, 0.12, 'triangle', 0.12);
                setTimeout(() => this.playBeep(990, 0.18, 'triangle', 0.12), 70);
            }

            updateMusic(active) {
                if (!this.initialized || this.muted || !active || this.musicVolume === 0) {
                    this.nextBeatTime = 0;
                    return;
                }
                if (this.ctx.currentTime >= this.nextBeatTime) {
                    const notes = [110, 164.81, 130.81, 164.81, 146.83, 196, 130.81, 164.81];
                    this.playBeep(notes[this.musicStep % notes.length], 0.15, 'triangle', 0.035 * this.musicVolume);
                    this.musicStep++;
                    this.nextBeatTime = this.ctx.currentTime + 0.22;
                }
            }

            playFinish() {
                const notes = [523.25, 659.25, 783.99, 1046.5];
                notes.forEach((n, i) => {
                    setTimeout(() => this.playBeep(n, 0.28, 'triangle', 0.14), i * 110);
                });
            }

            toggleMute() {
                this.muted = !this.muted;
                this.updateVolume();
                if (this.muted && this.initialized) {
                    this.updateEngine(0, false, false);
                }
                return this.muted;
            }

            updateVolume() {
                if (this.masterGain) {
                    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
                }
            }
        }

        const sound = new SoundEngine();

        /* =====================================================================
           INICIALIZAÇÃO THREE.JS (Cena, Câmera, Renderer, Luzes)
        ====================================================================== */
        const canvas = document.getElementById('game-canvas');
        const scene = new THREE.Scene();

        scene.background = new THREE.Color(0x56b4e9);
        scene.fog = new THREE.FogExp2(0xead0b3, 0.0014);

        const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.5, 1400);
        const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFShadowMap; // permite ajustar a suavidade com shadow.radius

        // Iluminação do deserto
        const hemiLight = new THREE.HemisphereLight(0xfff6e5, 0x9c5a3c, 0.95);
        scene.add(hemiLight);

        // Luz Direcional (Sol)
        const dirLight = new THREE.DirectionalLight(0xfff2cc, 1.35);
        dirLight.position.set(180, 210, 130);
        dirLight.castShadow = true;
        dirLight.shadow.mapSize.width = 1024;
        dirLight.shadow.mapSize.height = 1024;
        dirLight.shadow.camera.near = 10;
        dirLight.shadow.camera.far = 700;
        const d = 100; // área menor = sombra mais definida; ela acompanha o carro
        dirLight.shadow.camera.left = -d;
        dirLight.shadow.camera.right = d;
        dirLight.shadow.camera.top = d;
        dirLight.shadow.camera.bottom = -d;
        scene.add(dirLight, dirLight.target);

        // Soft shadows
        dirLight.shadow.radius = 3;        // suavidade da borda
        dirLight.shadow.bias = -0.0005;
        dirLight.shadow.normalBias = 0.6;  // evita listras nas superfícies
        const sunOffset = dirLight.position.clone();
        const sunCenter = new THREE.Vector3(), sunDir = new THREE.Vector3();
        const sunRight = new THREE.Vector3(), sunUp = new THREE.Vector3();

        function followShadows(focus) {
            // anda em passos de um texel para a sombra não tremer
            sunDir.copy(sunOffset).normalize();
            sunRight.set(0, 1, 0).cross(sunDir).normalize();
            sunUp.crossVectors(sunDir, sunRight);
            const texel = 200 / dirLight.shadow.mapSize.x;
            const snap = axis => Math.round(focus.dot(axis) / texel) * texel;
            sunCenter.set(0, 0, 0).addScaledVector(sunRight, snap(sunRight))
                .addScaledVector(sunUp, snap(sunUp)).addScaledVector(sunDir, focus.dot(sunDir));
            dirLight.target.position.copy(sunCenter);
            dirLight.position.copy(sunCenter).add(sunOffset);
        }

        function applyQualitySettings(quality) {
            selectedQuality = quality;
            PBR.setQuality(FX.on('pbr') ? quality : 'low');
            Scatter.setQuality(quality);
            const space = selectedTrack === 'nebula';
            const nightmare = selectedTrack === 'nightmare';
            const coast = selectedTrack === 'coast';
            const shadowSize = quality === 'high' ? 2048 : 1024;
            if (dirLight.shadow.mapSize.x !== shadowSize && dirLight.shadow.map) {
                dirLight.shadow.map.dispose();
                dirLight.shadow.map = null;
            }
            if (quality === 'low') {
                renderer.setPixelRatio(1);
                renderer.shadowMap.enabled = false;
                scene.userData.fog = 1.2 * (space ? 0.0011 : nightmare ? 0.0021 : coast ? 0.0008 : 0.002);
            } else if (quality === 'medium') {
                renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
                renderer.shadowMap.enabled = true;
                dirLight.shadow.mapSize.set(1024, 1024);
                scene.userData.fog = 1.2 * (space ? 0.00075 : nightmare ? 0.00145 : coast ? 0.0005 : 0.0014);
            } else {
                renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
                renderer.shadowMap.enabled = true;
                dirLight.shadow.mapSize.set(2048, 2048);
                scene.userData.fog = 1.2 * (space ? 0.0006 : coast ? 0.0004 : 0.0011);
            }
        }

        /* =====================================================================
           GERAÇÃO DE TEXTURAS PROCEDURAIS (CanvasTexture)
        ====================================================================== */
        function createRoadTexture() {
            const c = document.createElement('canvas');
            c.width = 512;
            c.height = 512;
            const ctx = c.getContext('2d');

            // Asfalto escuro com leve granulado
            ctx.fillStyle = '#3b3f46';
            ctx.fillRect(0, 0, 512, 512);
            for (let i = 0; i < 4000; i++) {
                const x = Math.random() * 512;
                const y = Math.random() * 512;
                const v = 30 + Math.floor(Math.random() * 22);
                ctx.fillStyle = `rgb(${v},${v},${v + 5})`;
                ctx.fillRect(x, y, 2, 2);
            }

            // Zebras vermelhas e brancas nas bordas
            const stripeCount = 8;
            const sh = 512 / stripeCount;
            for (let i = 0; i < stripeCount; i++) {
                ctx.fillStyle = ['#ef4444', '#f8fafc', '#f97316', '#f8fafc'][i % 4];
                ctx.fillRect(0, i * sh, 36, sh);
                ctx.fillRect(512 - 36, i * sh, 36, sh);
            }

            // Faixas brancas contínuas internas
            ctx.fillStyle = '#e2e8f0';
            ctx.fillRect(46, 0, 6, 512);
            ctx.fillRect(512 - 52, 0, 6, 512);

            // Faixa central tracejada
            ctx.fillStyle = '#fb923c';
            for (let i = 0; i < 4; i++) {
                ctx.fillRect(256 - 5, i * 128 + 20, 10, 72);
            }

            const tex = new THREE.CanvasTexture(c);
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            tex.anisotropy = 4;
            return tex;
        }

        function createCheckerTexture() {
            const c = document.createElement('canvas');
            c.width = 256;
            c.height = 64;
            const ctx = c.getContext('2d');
            const size = 16;
            for (let y = 0; y < 4; y++) {
                for (let x = 0; x < 16; x++) {
                    ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#111827';
                    ctx.fillRect(x * size, y * size, size, size);
                }
            }
            const tex = new THREE.CanvasTexture(c);
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            return tex;
        }

        let trackGroup = new THREE.Group();
        scene.add(trackGroup);

        function createSkyDome() {
            const c = document.createElement('canvas');
            c.width = 32;
            c.height = 256;
            const ctx = c.getContext('2d');
            const grad = ctx.createLinearGradient(0, 0, 0, 256);
            grad.addColorStop(0.0, '#1d6fa5');
            grad.addColorStop(0.45, '#56b4e9');
            grad.addColorStop(0.72, '#fde6c2');
            grad.addColorStop(1.0, '#e0a96d');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, 32, 256);

            const tex = new THREE.CanvasTexture(c);
            const geo = new THREE.SphereGeometry(800, 24, 16);
            const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false });
            const sky = new THREE.Mesh(geo, mat);
            trackGroup.add(sky);

            // Sol estilizado
            const sunGeo = new THREE.CircleGeometry(38, 32);
            const sunMat = new THREE.MeshBasicMaterial({ color: 0xfde047, fog: false });
            const sun = new THREE.Mesh(sunGeo, sunMat);
            sun.position.set(320, 220, -450);
            sun.lookAt(0, 0, 0);
            trackGroup.add(sun);
        }
        createSkyDome();

        /* Circuito Cânion */
        const trackControlPoints = [
            new THREE.Vector3(0, 4, 180),
            new THREE.Vector3(115, 4, 180),
            new THREE.Vector3(210, 14, 130),
            new THREE.Vector3(245, 28, 30),
            new THREE.Vector3(205, 32, -85),
            new THREE.Vector3(110, 36, -155),
            new THREE.Vector3(0, 38, -170),
            new THREE.Vector3(-115, 34, -155),
            new THREE.Vector3(-215, 18, -95),
            new THREE.Vector3(-240, 10, 10),
            new THREE.Vector3(-200, 6, 115),
            new THREE.Vector3(-110, 4, 165)
        ];
        const trackCurve = new THREE.CatmullRomCurve3(trackControlPoints, true, 'catmullrom', 0.45);
        let TRACK_SEGMENTS = 420;
        let trackPoints = [];
        let trackTangents = [];
        let trackNormals = [];
        let trackRights = [];
        let ramps = [
            { index: 296, height: 4.4, label: 'SALTO 1' },
            { index: 312, height: 4.8, label: 'SALTO 2' },
            { index: 396, height: 6.2, label: 'MEGA RAMPA' }
        ];

        function sampleTrack(curve, bankAt, minimumHeight) {
            trackPoints = [];
            trackTangents = [];
            trackNormals = [];
            trackRights = [];
            for (let i = 0; i < TRACK_SEGMENTS; i++) {
                const p = curve.getPointAt(i / TRACK_SEGMENTS);
                if (minimumHeight) p.y = Math.max(p.y, minimumHeight(p, curve.getTangentAt(i / TRACK_SEGMENTS)));
                ramps.forEach(ramp => {
                    const distance = Math.min(Math.abs(i - ramp.index), TRACK_SEGMENTS - Math.abs(i - ramp.index));
                    if (distance < 7) p.y += ramp.height * Math.pow(Math.cos(distance * Math.PI / 14), 2);
                });
                trackPoints.push(p);
            }
            for (let i = 0; i < TRACK_SEGMENTS; i++) {
                const tan = trackPoints[(i + 1) % TRACK_SEGMENTS].clone().sub(trackPoints[(i - 1 + TRACK_SEGMENTS) % TRACK_SEGMENTS]).normalize();
                const norm = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
                trackTangents.push(tan);
                trackNormals.push(norm);
                trackRights.push(norm.clone().applyAxisAngle(tan, bankAt(i / TRACK_SEGMENTS)).normalize());
            }
        }
        function canyonBank(t) {
            if (t > 0.12 && t < 0.28) return Math.sin((t - 0.12) / 0.16 * Math.PI) * 0.30;
            if (t > 0.68 && t < 0.80) return Math.sin((t - 0.68) / 0.12 * Math.PI) * 0.22;
            return 0;
        }
        sampleTrack(trackCurve, canyonBank);

        // Chão desértico
        const groundGeo = new THREE.PlaneGeometry(1600, 1600);
        const groundMat = new THREE.MeshStandardMaterial({ color: 0xd69660, roughness: 0.95, flatShading: true });
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -0.15;
        ground.receiveShadow = true;
        trackGroup.add(ground);

        // Geometria da pista (Ribbon)
        function buildTrackMesh() {
            const positions = [];
            const uvs = [];
            const indices = [];

            for (let i = 0; i <= TRACK_SEGMENTS; i++) {
                const idx = i % TRACK_SEGMENTS;
                const p = trackPoints[idx];
                const n = trackRights[idx];

                const left = p.clone().addScaledVector(n, -HALF_WIDTH);
                const right = p.clone().addScaledVector(n, HALF_WIDTH);

                positions.push(left.x, left.y, left.z);
                positions.push(right.x, right.y, right.z);

                const v = (i / TRACK_SEGMENTS) * (selectedTrack === 'coast' ? 90 : 48);
                uvs.push(0, v);
                uvs.push(1, v);

                if (i < TRACK_SEGMENTS) {
                    const base = i * 2;
                    indices.push(base, base + 1, base + 2);
                    indices.push(base + 1, base + 3, base + 2);
                }
            }

            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
            geo.setIndex(indices);
            geo.computeVertexNormals();

            const mat = new THREE.MeshStandardMaterial({
                map: selectedTrack === 'coast' ? createCoastalRoadTexture() :
                    selectedTrack === 'nebula' ? createNebulaRoadTexture() :
                    selectedTrack === 'nightmare' ? createNightmareRoadTexture() : createRoadTexture(),
                roughness: selectedTrack === 'nebula' ? 0.42 : selectedTrack === 'nightmare' ? 0.78 : 0.72,
                metalness: selectedTrack === 'nebula' ? 0.55 : selectedTrack === 'nightmare' ? 0.12 : 0.08
            });

            const mesh = new THREE.Mesh(geo, mat);
            mesh.receiveShadow = true;
            trackGroup.add(mesh);
        }
        buildTrackMesh();

        function trackOrientation(index) {
            const forward = trackTangents[index].clone();
            const right = trackRights[index].clone().negate();
            const up = new THREE.Vector3().crossVectors(forward, right).normalize();
            return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, forward));
        }

        // Linha de Largada/Chegada quadriculada + Pórtico
        function buildStartLine() {
            const p = trackPoints[0];
            const tan = trackTangents[0];
            const angle = Math.atan2(tan.x, tan.z);

            const lineGeo = new THREE.PlaneGeometry(TRACK_WIDTH, 4.5);
            const lineMat = new THREE.MeshBasicMaterial({ map: createCheckerTexture(), side: THREE.DoubleSide });
            const line = new THREE.Mesh(lineGeo, lineMat);
            line.quaternion.copy(trackOrientation(0));
            line.rotateX(-Math.PI / 2);
            line.position.copy(p);
            line.position.y += 0.06;
            trackGroup.add(line);

            // Pórtico de Largada
            const gantry = new THREE.Group();
            gantry.position.copy(p);
            gantry.rotation.y = angle;

            const nightmare = selectedTrack === 'nightmare';
            const coast = selectedTrack === 'coast';
            const pillarGeo = nightmare ? new THREE.BoxGeometry(3.2, p.y + 18, 3.2) :
                coast ? new THREE.BoxGeometry(2.6, 19, 2.6) : new THREE.BoxGeometry(1.4, 11, 1.4);
            const pillarMat = nightmare ?
                new THREE.MeshStandardMaterial({ color: 0x2c2233, roughness: 0.88 }) :
                coast ? new THREE.MeshStandardMaterial({ color: 0x7c4a2d, roughness: 0.82 }) :
                new THREE.MeshStandardMaterial({ color: 0x1e1b4b, metalness: 0.6, roughness: 0.3 });
            const leftP = new THREE.Mesh(pillarGeo, pillarMat);
            leftP.position.set(-HALF_WIDTH - (nightmare || coast ? 1.8 : 1.2), nightmare ? (18 - p.y) / 2 : coast ? 9.5 : 5.5, 0);
            leftP.castShadow = true;
            const rightP = leftP.clone();
            rightP.position.x = HALF_WIDTH + (nightmare || coast ? 1.8 : 1.2);

            const barGeo = new THREE.BoxGeometry(TRACK_WIDTH + (nightmare || coast ? 7 : 4), coast ? 3.6 : 2.4, nightmare ? 2.6 : coast ? 2.2 : 1.6);
            const barMat = new THREE.MeshStandardMaterial({
                color: nightmare ? 0x2c2233 : coast ? 0x0ea5e9 : 0x7e22ce,
                emissive: nightmare || coast ? 0x000000 : 0x4c1d95,
                emissiveIntensity: nightmare || coast ? 0 : 0.7
            });
            const bar = new THREE.Mesh(barGeo, barMat);
            bar.position.set(0, nightmare ? 15.5 : coast ? 16.5 : 10.2, 0);

            gantry.add(leftP, rightP, bar);
            if (nightmare) {
                const lampGeometry = new THREE.SphereGeometry(1.1, 10, 10);
                const lampMaterial = new THREE.MeshBasicMaterial({ color: 0xf97316 });
                for (const side of [-1, 1]) {
                    const lamp = new THREE.Mesh(lampGeometry, lampMaterial);
                    lamp.position.set(side * (HALF_WIDTH + 1.8), 18.8, 0);
                    gantry.add(lamp);
                }
            }
            trackGroup.add(gantry);
        }
        buildStartLine();

        // Faixas de NITRO (turbo pads azuis/dourados na pista)
        let boostPads = [];
        function buildBoostPads() {
            const padIndices = selectedTrack === 'coast' ?
                [24, 75, 125, 175, 225, 275, 325, 370, 430] : selectedTrack === 'nebula' ?
                [24, 60, 85, 155, 190, 245, 282, 320, 370] : selectedTrack === 'nightmare' ?
                [24, 60, 104, 144, 238, 270, 298, 342, 385] :
                [24, 60, 104, 170, 214, 260, 290, 306, 390];
            const padGeo = new THREE.PlaneGeometry(5.5, 9);
            const padMat = new THREE.MeshBasicMaterial({ color: 0x102331, side: THREE.DoubleSide });
            const edgeGeo = new THREE.PlaneGeometry(0.13, 8.5);
            const edgeMat = new THREE.MeshBasicMaterial({ color: 0x49e9f4, side: THREE.DoubleSide });
            const chevron = new THREE.Shape();
            chevron.moveTo(-1.6, 0.6);
            chevron.lineTo(0, -0.8);
            chevron.lineTo(1.6, 0.6);
            chevron.lineTo(1.6, 1.15);
            chevron.lineTo(0, -0.25);
            chevron.lineTo(-1.6, 1.15);
            chevron.closePath();
            const chevronGeo = new THREE.ShapeGeometry(chevron);
            const chevronMat = new THREE.MeshBasicMaterial({ color: 0x72f8ff, side: THREE.DoubleSide });

            padIndices.forEach((segIdx, idx) => {
                const p = trackPoints[segIdx];
                const n = trackRights[segIdx];
                const offset = (idx % 2 === 0 ? 4.5 : -4.5);
                const pos = p.clone().addScaledVector(n, offset);

                const pad = new THREE.Group();
                pad.quaternion.copy(trackOrientation(segIdx));
                pad.position.copy(pos);
                pad.position.y += 0.08;
                const base = new THREE.Mesh(padGeo, padMat);
                base.rotation.x = -Math.PI / 2;
                pad.add(base);
                for (const x of [-2.5, 2.5]) {
                    const edge = new THREE.Mesh(edgeGeo, edgeMat);
                    edge.rotation.x = -Math.PI / 2;
                    edge.position.set(x, 0.02, 0);
                    pad.add(edge);
                }
                for (const z of [-2.6, 0, 2.6]) {
                    const arrow = new THREE.Mesh(chevronGeo, chevronMat);
                    arrow.rotation.x = -Math.PI / 2;
                    arrow.position.set(0, 0.025, z);
                    pad.add(arrow);
                }
                trackGroup.add(pad);

                boostPads.push({ pos: pos.clone(), radius: 5.5, mesh: pad });
            });
        }
        buildBoostPads();

        buildCanyonScenery(trackGroup, trackPoints, trackTangents, trackNormals, trackRights, ramps, HALF_WIDTH, trackOrientation);

        /* =====================================================================
           MODELO 3D DOS CARROS
        ====================================================================== */
        function createPoliceCarMesh() {
            const group = new THREE.Group();
            const body = new THREE.MeshStandardMaterial({ color: 0x55a9ed, roughness: 0.6, flatShading: true });
            const dark = new THREE.MeshStandardMaterial({ color: 0x26374a, roughness: 0.7, flatShading: true });
            const orange = new THREE.MeshStandardMaterial({ color: 0xee803d, roughness: 0.6, flatShading: true });
            const glass = new THREE.MeshStandardMaterial({ color: 0x9bd5e6, roughness: 0.25, metalness: 0.25 });
            const rubber = new THREE.MeshStandardMaterial({ color: 0x20262d, roughness: 0.95, flatShading: true });
            const sidewall = new THREE.MeshStandardMaterial({ color: 0x515960, roughness: 0.9 });
            const metal = new THREE.MeshStandardMaterial({ color: 0x7e8d98, metalness: 0.5, roughness: 0.5 });
            const outlines = new THREE.LineBasicMaterial({ color: 0x1d3853 });
            const headlight = new THREE.MeshBasicMaterial({ color: 0xfff0a3 });
            const tailMat = new THREE.MeshBasicMaterial({ color: 0xa82a24 });

            function box(parent, size, pos, material, outlined = true) {
                const geometry = new THREE.BoxGeometry(...size);
                const mesh = new THREE.Mesh(geometry, material);
                mesh.position.set(...pos);
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                if (outlined) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), outlines));
                parent.add(mesh);
                return mesh;
            }

            function bar(parent, start, end, radius, material) {
                const from = new THREE.Vector3(...start);
                const to = new THREE.Vector3(...end);
                const direction = to.clone().sub(from);
                const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 8), material);
                mesh.position.copy(from.add(to).multiplyScalar(0.5));
                mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
                mesh.castShadow = true;
                parent.add(mesh);
            }

            function label(text, width, height, pos, rotationY) {
                const canvas = document.createElement('canvas');
                canvas.width = 512;
                canvas.height = 128;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#e5f4ff';
                ctx.font = 'bold 68px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(text, 256, 64);
                const texture = new THREE.CanvasTexture(canvas);
                texture.encoding = THREE.sRGBEncoding;
                const mesh = new THREE.Mesh(
                    new THREE.PlaneGeometry(width, height),
                    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
                );
                mesh.position.set(...pos);
                mesh.rotation.y = rotationY;
                group.add(mesh);
            }

            // Chassis, forward cabin and short rear pickup bed.
            box(group, [2.55, 0.36, 4.65], [0, 0.52, 0], dark);
            box(group, [2.48, 0.78, 4.55], [0, 1.03, 0], body);
            box(group, [2.33, 1.06, 2.45], [0, 1.94, 0.43], body);
            box(group, [2.48, 0.18, 2.6], [0, 2.53, 0.43], body);
            box(group, [2.3, 0.18, 0.75], [0, 1.51, 2.0], body);
            box(group, [2.27, 0.12, 1.15], [0, 1.48, -1.69], dark);
            [-1, 1].forEach(side => {
                box(group, [0.18, 0.49, 1.34], [side * 1.16, 1.65, -1.69], body);
                box(group, [0.25, 0.24, 1.26], [side * 1.29, 1.42, 1.55], body);
                box(group, [0.25, 0.24, 1.26], [side * 1.29, 1.42, -1.55], body);
            });

            // Dark frames and pale blue glass on every side of the cabin.
            box(group, [2.08, 0.77, 0.08], [0, 2.02, 1.67], dark);
            box(group, [1.87, 0.6, 0.04], [0, 2.02, 1.73], glass);
            box(group, [1.94, 0.7, 0.08], [0, 2.02, -0.83], dark);
            box(group, [1.73, 0.52, 0.04], [0, 2.02, -0.89], glass);
            [-1, 1].forEach(side => {
                [1.02, -0.16].forEach(z => {
                    box(group, [0.08, 0.78, 1.04], [side * 1.18, 2.02, z], dark);
                    box(group, [0.04, 0.6, 0.86], [side * 1.23, 2.02, z], glass);
                });
                box(group, [0.08, 0.16, 0.28], [side * 1.28, 1.38, -0.16], dark);
                box(group, [0.18, 0.24, 0.34], [side * 1.35, 1.93, 1.38], dark);
                box(group, [0.04, 0.15, 0.23], [side * 1.45, 1.93, 1.38], metal);
                label('POLÍCIA', 1.13, 0.25, [side * 1.247, 1.13, -0.04], side * Math.PI / 2);
            });

            // Front grille, headlights and orange tubular bull bar.
            box(group, [1.05, 0.5, 0.08], [0, 1.13, 2.31], dark);
            for (let x = -0.4; x <= 0.4; x += 0.2) {
                box(group, [0.07, 0.4, 0.04], [x, 1.13, 2.37], metal, false);
            }
            [-1, 1].forEach(side => {
                box(group, [0.52, 0.28, 0.08], [side * 0.86, 1.23, 2.31], dark);
                box(group, [0.42, 0.18, 0.04], [side * 0.86, 1.23, 2.37], headlight);
                bar(group, [side * 0.7, 0.46, 2.61], [side * 0.7, 1.42, 2.61], 0.07, orange);
                bar(group, [side * 1.2, 0.6, 2.35], [side * 1.4, 0.72, 2.59], 0.07, orange);
                bar(group, [side * 1.42, 0.47, 0.8], [side * 1.42, 0.47, -1.2], 0.065, orange);
                bar(group, [side * 1.42, 0.47, -1.2], [side * 1.22, 0.62, -1.4], 0.065, orange);
            });
            bar(group, [-1.4, 0.75, 2.6], [1.4, 0.75, 2.6], 0.08, orange);
            bar(group, [-0.7, 1.42, 2.61], [0.7, 1.42, 2.61], 0.07, orange);
            bar(group, [-0.7, 0.46, 2.61], [0.7, 0.46, 2.61], 0.07, orange);
            label('POLÍCIA 93.1', 1.65, 0.22, [0, 1.48, 2.35], 0);

            // Tailgate and rear bumper, visible from the driving camera.
            box(group, [2.25, 0.52, 0.12], [0, 1.29, -2.31], body);
            box(group, [1.55, 0.3, 0.04], [0, 1.3, -2.39], body);
            box(group, [2.64, 0.2, 0.24], [0, 0.62, -2.38], metal);
            [-1, 1].forEach(side => {
                box(group, [0.2, 0.36, 0.08], [side * 1.05, 1.3, -2.4], dark);
                box(group, [0.12, 0.26, 0.04], [side * 1.05, 1.3, -2.46], tailMat);
                bar(group, [side * 1.08, 1.75, -1.95], [side * 1.08, 2.35, -1.05], 0.06, orange);
                bar(group, [side * 1.08, 1.75, -1.95], [side * 1.08, 1.55, -2.18], 0.06, orange);
            });
            bar(group, [-1.08, 2.35, -1.05], [1.08, 2.35, -1.05], 0.06, orange);

            // Roof rack, warning light and aerials.
            [-1, 1].forEach(side => {
                bar(group, [side * 1.05, 2.69, -0.68], [side * 1.05, 2.69, 1.44], 0.035, dark);
                [-0.62, 0.42, 1.36].forEach(z => {
                    bar(group, [side * 1.05, 2.53, z], [side * 1.05, 2.78, z], 0.035, dark);
                });
                bar(group, [side * 0.86, 2.65, -0.55], [side * 0.86, 3.62, -0.55], 0.022, dark);
            });
            [-0.62, 0.42, 1.36].forEach(z => {
                bar(group, [-1.05, 2.69, z], [1.05, 2.69, z], 0.035, dark);
            });
            box(group, [1.45, 0.18, 0.26], [0, 2.82, 1.05], dark);
            box(group, [0.6, 0.14, 0.28], [-0.35, 2.84, 1.06], new THREE.MeshBasicMaterial({ color: 0xee3322 }));
            box(group, [0.6, 0.14, 0.28], [0.35, 2.84, 1.06], new THREE.MeshBasicMaterial({ color: 0x13d5d4 }));

            // Each wheel carries its rim and tread so all parts turn together.
            const wheels = [];
            const treadGeometry = new THREE.BoxGeometry(0.5, 0.1, 0.17);
            [-1, 1].forEach((side, sideIndex) => {
                [1.53, -1.53].forEach((z, axleIndex) => {
                    const steering = new THREE.Group();
                    steering.position.set(side * 1.77, 0.68, z);
                    group.add(steering);
                    const wheel = new THREE.Group();
                    steering.add(wheel);
                    const tireGeometry = new THREE.CylinderGeometry(0.68, 0.68, 0.48, 16);
                    tireGeometry.rotateZ(Math.PI / 2);
                    const tire = new THREE.Mesh(tireGeometry, rubber);
                    tire.castShadow = true;
                    wheel.add(tire);
                    const rimGeometry = new THREE.CylinderGeometry(0.43, 0.43, 0.5, 16);
                    rimGeometry.rotateZ(Math.PI / 2);
                    wheel.add(new THREE.Mesh(rimGeometry, sidewall));
                    const hubGeometry = new THREE.CylinderGeometry(0.27, 0.27, 0.53, 12);
                    hubGeometry.rotateZ(Math.PI / 2);
                    wheel.add(new THREE.Mesh(hubGeometry, orange));
                    const tread = new THREE.InstancedMesh(treadGeometry, rubber, 12);
                    for (let i = 0; i < 12; i++) {
                        const angle = i * Math.PI / 6;
                        const transform = new THREE.Matrix4().makeRotationX(angle);
                        transform.setPosition(0, Math.cos(angle) * 0.67, Math.sin(angle) * 0.67);
                        tread.setMatrixAt(i, transform);
                    }
                    tread.castShadow = true;
                    wheel.add(tread);
                    wheels[axleIndex * 2 + sideIndex] = { steering, rolling: wheel };
                });
            });

            const flames = [-0.55, 0.55].map(x => {
                const flame = new THREE.Mesh(
                    new THREE.ConeGeometry(0.23, 1.2, 8),
                    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 })
                );
                flame.rotation.x = -Math.PI / 2;
                flame.position.set(x, 0.45, -2.95);
                flame.visible = false;
                group.add(flame);
                return flame;
            });
            return { group, wheels, tailMat, flames };
        }

        function createPurpleCarMesh(isSun = false) {
            const group = new THREE.Group();
            const purple = new THREE.MeshStandardMaterial({ color: isSun ? 0xf47d2e : 0x7029b2, roughness: 0.48, metalness: 0.2, flatShading: true, side: THREE.DoubleSide });
            const orange = new THREE.MeshStandardMaterial({ color: 0xed814a, roughness: 0.55, metalness: 0.15 });
            const dark = new THREE.MeshStandardMaterial({ color: 0x252731, roughness: 0.8 });
            const glass = new THREE.MeshStandardMaterial({ color: 0x89b4c0, metalness: 0.35, roughness: 0.28, side: THREE.DoubleSide });
            const tireMaterial = new THREE.MeshStandardMaterial({ color: 0x1d2127, roughness: 0.95 });
            const treadMaterial = new THREE.MeshStandardMaterial({ color: 0x30353b, roughness: 0.95 });
            const rimMaterial = new THREE.MeshStandardMaterial({ color: 0x7d8388, roughness: 0.6, metalness: 0.45 });
            const lampMaterial = new THREE.MeshBasicMaterial({ color: 0xfff5dc });
            const tailMat = new THREE.MeshBasicMaterial({ color: 0xc13e23 });
            const outline = new THREE.LineBasicMaterial({ color: isSun ? 0x582e20 : 0x271739 });

            function box(parent, size, pos, material, outlined = true) {
                const geometry = new THREE.BoxGeometry(...size);
                const mesh = new THREE.Mesh(geometry, material);
                mesh.position.set(...pos);
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                if (outlined) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), outline));
                parent.add(mesh);
                return mesh;
            }

            function sideShape(points, width, material) {
                const shape = new THREE.Shape();
                points.forEach(([z, y], i) => {
                    if (i === 0) shape.moveTo(-z, y);
                    else shape.lineTo(-z, y);
                });
                shape.closePath();
                const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
                geometry.translate(0, 0, -width / 2);
                geometry.rotateY(Math.PI / 2);
                const mesh = new THREE.Mesh(geometry, material);
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 25), outline));
                group.add(mesh);
            }

            function panel(points, material) {
                const geometry = new THREE.BufferGeometry();
                geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
                geometry.setIndex([0, 1, 2, 0, 2, 3]);
                geometry.computeVertexNormals();
                const mesh = new THREE.Mesh(geometry, material);
                group.add(mesh);
            }

            function bar(start, end, radius, material) {
                const from = new THREE.Vector3(...start);
                const to = new THREE.Vector3(...end);
                const direction = to.clone().sub(from);
                const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 8), material);
                mesh.position.copy(from.add(to).multiplyScalar(0.5));
                mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
                mesh.castShadow = true;
                group.add(mesh);
            }

            // Silhouette of the low hatchback: long bonnet, sloping windscreen and short rear.
            sideShape([[2.35, 0.48], [2.3, 0.93], [2.08, 1.16], [1.12, 1.35],
                [0.48, 2.0], [isSun ? -0.85 : -1.12, 2.03], [isSun ? -1.6 : -1.72, 1.7], [-2.18, 1.19],
                [-2.18, 0.49]], 2.28, purple);
            box(group, [2.25, 0.17, 4.42], [0, 0.43, 0.05], dark);
            box(group, [2.37, 0.13, 0.38], [0, 0.34, 2.25], orange);
            box(group, [2.32, 0.12, 0.26], [0, 0.38, -2.19], orange);
            [-1, 1].forEach(side => {
                box(group, [0.1, 0.2, 2.15], [side * 1.17, 0.59, 0], orange);
                box(group, [0.06, 0.08, 2.08], [side * 1.18, 0.74, 0], dark);
                [1.48, -1.48].forEach(z => {
                    box(group, [0.34, 0.12, 1.04], [side * 1.24, 1.12, z], purple);
                    const arch = new THREE.Mesh(new THREE.RingGeometry(0.54, 0.67, 24, 1, 0, Math.PI), purple);
                    arch.position.set(side * 1.29, 0.52, z);
                    arch.rotation.y = Math.PI / 2;
                    group.add(arch);
                    for (let i = 1; i < 6; i++) {
                        const angle = i * Math.PI / 6;
                        const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), dark);
                        bolt.position.set(side * 1.3, 0.52 + Math.sin(angle) * 0.61, z + Math.cos(angle) * 0.61);
                        group.add(bolt);
                    }
                });
            });

            // Windows sit on the sloped body instead of a separate rectangular cabin.
            panel([[-1.01, 1.4, 1.13], [1.01, 1.4, 1.13],
                [1.01, 1.94, 0.60], [-1.01, 1.94, 0.60]], glass);
            panel([[0.96, 1.3, -2.13], [-0.96, 1.3, -2.13],
                [-0.96, 1.86, -1.51], [0.96, 1.86, -1.51]], glass);
            [-1, 1].forEach(side => {
                const x = side * 1.149;
                panel([[x, 1.4, 0.97], [x, 1.93, 0.44],
                    [x, 1.94, -0.27], [x, 1.4, -0.27]], glass);
                panel([[x, 1.4, -0.36], [x, 1.94, -0.36],
                    [x, 1.94, -1.08], [x, 1.4, -1.63]], glass);
                box(group, [0.18, 0.14, 0.28], [side * 1.25, 1.44, 0.7], rimMaterial);
                box(group, [0.05, 0.08, 0.26], [side * 1.17, 1.31, -0.4], dark);
                bar([side * 1.155, 0.79, 0.78], [side * 1.155, 1.36, 0.78], 0.012, dark);
                bar([side * 1.155, 0.79, -0.9], [side * 1.155, 1.36, -0.9], 0.012, dark);
                bar([side * 1.155, 0.79, -0.9], [side * 1.155, 0.79, 0.78], 0.012, dark);
            });
            bar([-0.95, 1.42, 1.16], [-0.12, 1.42, 1.16], 0.018, dark);
            bar([0.12, 1.42, 1.16], [0.95, 1.42, 1.16], 0.018, dark);

            [-1, 1].forEach(side => {
                const vent = box(group, [0.3, 0.025, 0.34], [side * 0.7, 1.33, 1.26], dark);
                vent.rotation.x = 0.195;
                for (let i = 0; i < 3; i++) {
                    const slat = box(group, [0.25, 0.02, 0.025], [side * 0.7, 1.35 - i * 0.016, 1.18 + i * 0.08], purple, false);
                    slat.rotation.x = 0.195;
                }
                const hoodLine = box(group, [0.025, 0.025, 0.65], [side * 0.4, 1.27, 1.58], dark, false);
                hoodLine.rotation.x = 0.195;
            });

            // Round race numbers are textures on the three-dimensional doors.
            if (!isSun) {
                const decalCanvas = document.createElement('canvas');
                decalCanvas.width = 256;
                decalCanvas.height = 256;
                const ctx = decalCanvas.getContext('2d');
                ctx.fillStyle = '#f6f2e7';
                ctx.beginPath();
                ctx.arc(128, 128, 119, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#57238e';
                ctx.font = 'bold 142px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('42', 128, 135);
                const decalTexture = new THREE.CanvasTexture(decalCanvas);
                decalTexture.encoding = THREE.sRGBEncoding;
                const decalMaterial = new THREE.MeshBasicMaterial({ map: decalTexture, transparent: true, depthWrite: false });
                [-1, 1].forEach(side => {
                    const number = new THREE.Mesh(new THREE.PlaneGeometry(0.67, 0.67), decalMaterial);
                    number.position.set(side * 1.151, 1.03, -0.06);
                    number.rotation.y = side * Math.PI / 2;
                    group.add(number);
                });
            }
            if (isSun) {
                [-1, 1].forEach(side => {
                    box(group, [0.06, 0.48, 0.23], [side * 1.17, 1.06, -1.03], dark);
                    for (let i = 0; i < 3; i++) {
                        box(group, [0.025, 0.4, 0.025], [side * 1.21, 1.06, -1.1 + i * 0.07], rimMaterial, false);
                    }
                    bar([side * 0.7, 2.02, -0.55], [side * 0.7, 2.9, -0.55], 0.018, dark);
                });
            }

            // Front lights, grille and orange protective bars.
            box(group, [1.2, 0.2, 0.06], [0, 0.85, 2.34], dark);
            box(group, [0.85, 0.08, 0.04], [0, 0.85, 2.38], lampMaterial);
            [-1, 1].forEach(side => {
                box(group, [0.56, 0.22, 0.08], [side * 0.78, 1.02, 2.29], dark);
                box(group, [0.46, 0.14, 0.04], [side * 0.78, 1.02, 2.35], lampMaterial);
                for (let i = 0; i < 3; i++) {
                    box(group, [0.02, 0.13, 0.025], [side * 0.78 + (i - 1) * 0.11, 1.02, 2.38], rimMaterial, false);
                }
                const fogLight = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.07, 16), lampMaterial);
                fogLight.rotation.x = Math.PI / 2;
                fogLight.position.set(side * 0.72, 0.63, 2.39);
                group.add(fogLight);
                bar([side * 0.72, 0.45, 2.48], [side * 0.72, 0.79, 2.48], 0.055, orange);
            });
            bar([-1.15, 0.62, 2.47], [1.15, 0.62, 2.47], 0.06, orange);

            // Rear lights and the high orange spoiler are visible while driving.
            box(group, [2.15, 0.16, 0.08], [0, 0.83, -2.22], dark);
            [-1, 1].forEach(side => {
                box(group, [0.32, 0.34, 0.09], [side * 0.91, 1.02, -2.21], tailMat);
                box(group, [0.1, 0.38, 0.1], [side * 0.74, 1.98, -1.67], dark);
                box(group, [0.08, 0.18, 0.45], [side * 1.14, 2.19, -1.73], orange);
            });
            box(group, [2.35, 0.12, 0.44], [0, 2.2, -1.73], orange);
            box(group, [0.7, 0.18, 0.03], [0, 0.68, -2.24], rimMaterial);
            box(group, [1.5, 0.035, 0.035], [0, 1.16, -2.24], dark, false);
            const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 12), rimMaterial);
            exhaust.rotation.x = Math.PI / 2;
            exhaust.position.set(0.65, 0.37, -2.34);
            group.add(exhaust);
            bar([0.75, 2.02, -1.25], [0.75, 2.9, -1.25], 0.018, dark);

            const wheels = [];
            const treadGeometry = new THREE.BoxGeometry(0.34, 0.025, 0.055);
            [-1, 1].forEach((side, sideIndex) => {
                [1.48, -1.48].forEach((z, axleIndex) => {
                    const steering = new THREE.Group();
                    steering.position.set(side * 1.54, 0.52, z);
                    group.add(steering);
                    const rolling = new THREE.Group();
                    steering.add(rolling);
                    const tireGeometry = new THREE.CylinderGeometry(0.52, 0.52, 0.36, 24);
                    tireGeometry.rotateZ(Math.PI / 2);
                    const tire = new THREE.Mesh(tireGeometry, tireMaterial);
                    tire.castShadow = true;
                    rolling.add(tire);
                    const rimGeometry = new THREE.CylinderGeometry(0.36, 0.36, 0.38, 24);
                    rimGeometry.rotateZ(Math.PI / 2);
                    rolling.add(new THREE.Mesh(rimGeometry, rimMaterial));
                    const centerGeometry = new THREE.CylinderGeometry(0.3, 0.3, 0.39, 24);
                    centerGeometry.rotateZ(Math.PI / 2);
                    rolling.add(new THREE.Mesh(centerGeometry, dark));
                    const hubGeometry = new THREE.CylinderGeometry(0.1, 0.1, 0.4, 12);
                    hubGeometry.rotateZ(Math.PI / 2);
                    rolling.add(new THREE.Mesh(hubGeometry, orange));
                    for (let i = 0; i < 5; i++) {
                        const angle = i * Math.PI * 2 / 5;
                        const spoke = box(rolling, [0.4, 0.3, 0.07],
                            [0, Math.cos(angle) * 0.19, Math.sin(angle) * 0.19], orange, false);
                        spoke.rotation.x = angle;
                    }
                    const tread = new THREE.InstancedMesh(treadGeometry, treadMaterial, 20);
                    for (let i = 0; i < 20; i++) {
                        const angle = i * Math.PI / 10;
                        const transform = new THREE.Matrix4().makeRotationX(angle);
                        transform.setPosition(0, Math.cos(angle) * 0.52, Math.sin(angle) * 0.52);
                        tread.setMatrixAt(i, transform);
                    }
                    tread.castShadow = true;
                    rolling.add(tread);
                    wheels[axleIndex * 2 + sideIndex] = { steering, rolling };
                });
            });

            const flames = [-0.5, 0.5].map(x => {
                const flame = new THREE.Mesh(
                    new THREE.ConeGeometry(0.2, 1.1, 8),
                    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 })
                );
                flame.rotation.x = -Math.PI / 2;
                flame.position.set(x, 0.38, -2.75);
                flame.visible = false;
                group.add(flame);
                return flame;
            });
            return { group, wheels, tailMat, flames };
        }

        function createCarMesh(colorHex, accentHex = 0x22d3ee, presetIndex = -1) {
            if (presetIndex === 0) return createPoliceCarMesh();
            if (presetIndex === 1) return createPurpleCarMesh(true);
            if (presetIndex === 2) return createPurpleCarMesh();
            const group = new THREE.Group();
            const outlineMat = new THREE.LineBasicMaterial({ color: 0x10243e, transparent: true, opacity: 0.75 });

            function addOutlinedMesh(geometry, material, position, rotation = null) {
                const mesh = new THREE.Mesh(geometry, material);
                mesh.position.set(position[0], position[1], position[2]);
                if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
                mesh.castShadow = true;
                group.add(mesh);

                const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 28), outlineMat);
                edges.position.copy(mesh.position);
                if (rotation) edges.rotation.copy(mesh.rotation);
                group.add(edges);
                return mesh;
            }

            // Chassi e carroceria angular, inspirada em um utilitário de expedição.
            const bodyMat = new THREE.MeshStandardMaterial({
                color: colorHex,
                metalness: 0.22,
                roughness: 0.48,
                flatShading: true
            });
            const darkMat = new THREE.MeshStandardMaterial({ color: 0x263b55, roughness: 0.65, flatShading: true });
            const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45, flatShading: true });
            const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.4, metalness: 0.15 });

            addOutlinedMesh(new THREE.BoxGeometry(2.55, 0.82, 4.8), bodyMat, [0, 0.86, 0]);
            addOutlinedMesh(new THREE.BoxGeometry(2.75, 0.42, 3.95), darkMat, [0, 0.38, -0.12]);

            // Cabine elevada com teto largo.
            addOutlinedMesh(new THREE.BoxGeometry(2.34, 1.18, 2.45), bodyMat, [0, 1.72, -0.35]);
            addOutlinedMesh(new THREE.BoxGeometry(2.42, 0.22, 2.62), accentMat, [0, 2.38, -0.35]);

            // Vidros azuis grandes, como uma cabine de desenho industrial.
            const glassMat = new THREE.MeshStandardMaterial({
                color: 0x9bdcf4,
                transparent: true,
                opacity: 0.72,
                roughness: 0.12,
                metalness: 0.45
            });
            addOutlinedMesh(new THREE.BoxGeometry(1.78, 0.72, 0.08), glassMat, [0, 1.78, 0.91]);
            [-1.12, 1.12].forEach(side => {
                addOutlinedMesh(new THREE.BoxGeometry(0.08, 0.72, 1.12), glassMat, [side, 1.78, -0.12]);
            });

            function createVehicleLabel(text, backgroundColor = '#4e9ed3', textColor = '#ffffff') {
                const labelCanvas = document.createElement('canvas');
                labelCanvas.width = 512;
                labelCanvas.height = 128;
                const labelContext = labelCanvas.getContext('2d');
                labelContext.fillStyle = backgroundColor;
                labelContext.fillRect(0, 0, labelCanvas.width, labelCanvas.height);
                labelContext.strokeStyle = '#173452';
                labelContext.lineWidth = 10;
                labelContext.strokeRect(5, 5, labelCanvas.width - 10, labelCanvas.height - 10);
                labelContext.fillStyle = textColor;
                labelContext.font = '700 54px Arial';
                labelContext.textAlign = 'center';
                labelContext.textBaseline = 'middle';
                labelContext.fillText(text, 256, 66);
                const texture = new THREE.CanvasTexture(labelCanvas);
                texture.colorSpace = THREE.SRGBColorSpace;
                return texture;
            }

            const frontLabel = new THREE.Mesh(
                new THREE.PlaneGeometry(1.55, 0.38),
                new THREE.MeshBasicMaterial({
                    map: createVehicleLabel('POLÍCIA 93.1'),
                    transparent: true
                })
            );
            frontLabel.position.set(0, 1.04, 2.49);
            frontLabel.rotation.y = 0;
            group.add(frontLabel);

            [-1.205, 1.205].forEach(side => {
                const sideLabel = new THREE.Mesh(
                    new THREE.PlaneGeometry(1.18, 0.28),
                    new THREE.MeshBasicMaterial({
                        map: createVehicleLabel('POLÍCIA', '#68a8d8'),
                        transparent: true
                    })
                );
                sideLabel.position.set(side, 1.02, -0.25);
                sideLabel.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
                group.add(sideLabel);
            });

            // Grades, faróis e para-choques do utilitário.
            addOutlinedMesh(new THREE.BoxGeometry(1.65, 0.52, 0.12), darkMat, [0, 1.02, 2.43]);
            const headMat = new THREE.MeshBasicMaterial({ color: 0xfff1a6 });
            [-0.78, 0.78].forEach(side => {
                addOutlinedMesh(new THREE.BoxGeometry(0.54, 0.22, 0.12), headMat, [side, 1.13, 2.51]);
            });
            addOutlinedMesh(new THREE.BoxGeometry(2.76, 0.28, 0.32), orangeMat, [0, 0.54, 2.66]);
            addOutlinedMesh(new THREE.BoxGeometry(2.76, 0.22, 0.38), darkMat, [0, 0.48, -2.48]);

            // Lanterna traseira vermelha.
            const tailMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
            [-0.82, 0.82].forEach(side => {
                addOutlinedMesh(new THREE.BoxGeometry(0.48, 0.24, 0.12), tailMat, [side, 1.05, -2.47]);
            });

            // Guincho/grade frontal e proteções laterais cor laranja.
            [-1.28, 1.28].forEach(side => {
                addOutlinedMesh(new THREE.BoxGeometry(0.16, 0.7, 1.55), orangeMat, [side, 0.72, 1.76]);
            });
            [-1.38, 1.38].forEach(side => {
                addOutlinedMesh(new THREE.BoxGeometry(0.12, 0.48, 2.6), orangeMat, [side, 0.82, -0.2]);
            });

            // Grades de proteção dianteiras.
            for (let x = -0.78; x <= 0.78; x += 0.26) {
                addOutlinedMesh(new THREE.BoxGeometry(0.06, 0.55, 0.08), orangeMat, [x, 0.92, 2.68]);
            }

            // Rack de teto com suportes e equipamentos.
            addOutlinedMesh(new THREE.BoxGeometry(2.58, 0.11, 0.12), darkMat, [0, 2.66, 0.72]);
            addOutlinedMesh(new THREE.BoxGeometry(2.58, 0.11, 0.12), darkMat, [0, 2.66, -1.3]);
            [-1.22, 1.22].forEach(side => {
                addOutlinedMesh(new THREE.BoxGeometry(0.1, 0.12, 2.05), darkMat, [side, 2.66, -0.29]);
                addOutlinedMesh(new THREE.BoxGeometry(0.08, 0.62, 0.08), darkMat, [side, 2.42, -1.18]);
                addOutlinedMesh(new THREE.BoxGeometry(0.08, 0.62, 0.08), darkMat, [side, 2.42, 0.62]);
            });

            const redLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
            const greenLightMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
            addOutlinedMesh(new THREE.BoxGeometry(0.58, 0.16, 0.18), redLightMat, [-0.62, 2.84, 0]);
            addOutlinedMesh(new THREE.BoxGeometry(0.58, 0.16, 0.18), greenLightMat, [0.62, 2.84, 0]);

            // Antenas finas.
            [-0.82, 0.82].forEach(side => {
                const antenna = new THREE.Mesh(
                    new THREE.CylinderGeometry(0.025, 0.025, 1.35, 6),
                    darkMat
                );
                antenna.position.set(side, 3.22, -0.95);
                antenna.rotation.z = side * -0.06;
                group.add(antenna);
            });

            // Rodas grandes de pneu, com desenho mais robusto.
            const wheelGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.48, 12);
            wheelGeo.rotateZ(Math.PI / 2);
            const wheelMat = new THREE.MeshStandardMaterial({ color: 0x171d27, roughness: 0.92, flatShading: true });
            const rimMat = new THREE.MeshStandardMaterial({ color: 0x8898a9, roughness: 0.5, metalness: 0.35 });
            const wheelPositions = [
                [-1.32, 0.68, 1.55], [1.32, 0.68, 1.55],
                [-1.32, 0.68, -1.55], [1.32, 0.68, -1.55]
            ];
            const wheels = [];
            wheelPositions.forEach(pos => {
                const steering = new THREE.Group();
                steering.position.set(pos[0], pos[1], pos[2]);
                group.add(steering);

                const wheel = new THREE.Group();
                steering.add(wheel);
                const tire = new THREE.Mesh(wheelGeo, wheelMat);
                tire.castShadow = true;
                wheel.add(tire);

                const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.51, 10), rimMat);
                rim.geometry.rotateZ(Math.PI / 2);
                rim.castShadow = true;
                wheel.add(rim);
                wheels.push({ steering, rolling: wheel });
            });

            // Chama azul do Nitro.
            const flameGeo = new THREE.ConeGeometry(0.28, 1.6, 8);
            const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
            const flameL = new THREE.Mesh(flameGeo, flameMat);
            flameL.rotation.x = -Math.PI / 2;
            flameL.position.set(-0.55, 0.55, -2.95);
            flameL.visible = false;
            const flameR = flameL.clone();
            flameR.position.x = 0.55;
            group.add(flameL, flameR);

            return { group, wheels, tailMat, flames: [flameL, flameR] };
        }

        /* =====================================================================
           LÓGICA DOS CARROS (Jogador + 3 Rivais IA)
        ====================================================================== */
        let cars = [];
        let playerCar = null;

        function findNearestSegment(pos, hintIndex = -1) {
            let bestIdx = 0;
            let bestDistSq = Infinity;
            if (hintIndex >= 0) {
                for (let offset = -15; offset <= 15; offset++) {
                    const idx = (hintIndex + offset + TRACK_SEGMENTS) % TRACK_SEGMENTS;
                    const dx = pos.x - trackPoints[idx].x;
                    const dz = pos.z - trackPoints[idx].z;
                    const dSq = dx * dx + dz * dz;
                    if (dSq < bestDistSq) {
                        bestDistSq = dSq;
                        bestIdx = idx;
                    }
                }
            } else {
                for (let i = 0; i < TRACK_SEGMENTS; i++) {
                    const dx = pos.x - trackPoints[i].x;
                    const dz = pos.z - trackPoints[i].z;
                    const dSq = dx * dx + dz * dz;
                    if (dSq < bestDistSq) {
                        bestDistSq = dSq;
                        bestIdx = i;
                    }
                }
            }
            return bestIdx;
        }

        function getTrackSurface(pos, segment) {
            let best = null;
            for (const start of [(segment - 1 + TRACK_SEGMENTS) % TRACK_SEGMENTS, segment]) {
                const end = (start + 1) % TRACK_SEGMENTS;
                const a = trackPoints[start];
                const b = trackPoints[end];
                const dx = b.x - a.x;
                const dz = b.z - a.z;
                const t = Math.max(0, Math.min(1, ((pos.x - a.x) * dx + (pos.z - a.z) * dz) / (dx * dx + dz * dz)));
                const x = a.x + dx * t;
                const z = a.z + dz * t;
                const distance = (pos.x - x) ** 2 + (pos.z - z) ** 2;
                if (best && distance >= best.distance) continue;

                const right = trackRights[start].clone().lerp(trackRights[end], t);
                const tangent = trackTangents[start].clone().lerp(trackTangents[end], t);
                const lateral = ((pos.x - x) * right.x + (pos.z - z) * right.z) / (right.x * right.x + right.z * right.z);
                const determinant = tangent.x * right.z - tangent.z * right.x;
                best = {
                    distance,
                    height: a.y + (b.y - a.y) * t + lateral * right.y,
                    slopeX: (tangent.y * right.z - tangent.z * right.y) / determinant,
                    slopeZ: (tangent.x * right.y - tangent.y * right.x) / determinant
                };
            }
            return best;
        }

        function alignCarToTrack(car) {
            const surface = getTrackSurface(car.pos, car.segment);
            if (!car.airborne) car.pos.y = surface.height;
            const sin = Math.sin(car.heading);
            const cos = Math.cos(car.heading);
            const forwardSlope = surface.slopeX * sin + surface.slopeZ * cos;
            const sideSlope = surface.slopeX * cos - surface.slopeZ * sin;
            const pitch = -Math.atan(forwardSlope);
            const roll = Math.atan(sideSlope * Math.cos(pitch));
            car.mesh.group.rotation.set(car.airborne ? car.airPitch : pitch, car.heading, car.airborne ? car.airRoll : roll, 'YXZ');
        }

        function updateCarHeight(car, previousSegment, previousRoadHeight, dt) {
            const surface = getTrackSurface(car.pos, car.segment);
            const progress = (car.segment - previousSegment + TRACK_SEGMENTS) % TRACK_SEGMENTS;
            const roadVerticalSpeed = (surface.height - previousRoadHeight) / dt;
            const gravity = 60;
            const launchSpeed = Math.min(7, Math.max(0, car.groundVerticalSpeed));
            const forward = Math.sin(car.heading) * trackTangents[car.segment].x +
                Math.cos(car.heading) * trackTangents[car.segment].z;
            const nearRampCrest = ramps.some(ramp => {
                const offset = (car.segment - ramp.index + TRACK_SEGMENTS) % TRACK_SEGMENTS;
                return offset <= 1 || (selectedTrack !== 'coast' && offset >= TRACK_SEGMENTS - 1);
            });
            car.jumpLock = Math.max(0, car.jumpLock - dt);
            if (!car.airborne && car.jumpLock === 0 && car.speed > 26 && forward > 0.3 &&
                progress < 20 && nearRampCrest && launchSpeed > 1 &&
                launchSpeed - roadVerticalSpeed > gravity * dt * 0.5 + 0.6) {
                car.airborne = true;
                car.verticalSpeed = launchSpeed;
                car.airPitch = car.mesh.group.rotation.x;
                car.airRoll = car.mesh.group.rotation.z;
                car.jumpLock = 0.5;
            }
            if (car.airborne) {
                car.pos.y += car.verticalSpeed * dt - 0.5 * gravity * dt * dt;
                car.verticalSpeed -= gravity * dt;
                const targetPitch = -Math.atan2(car.verticalSpeed, Math.max(20, Math.abs(car.speed)));
                car.airPitch += (targetPitch - car.airPitch) * (1 - Math.exp(-2.2 * dt));
                car.airRoll *= Math.exp(-1.3 * dt);
                if (car.pos.y <= surface.height) {
                    const impactSpeed = Math.max(0, roadVerticalSpeed - car.verticalSpeed);
                    const forwardSlope = surface.slopeX * Math.sin(car.heading) + surface.slopeZ * Math.cos(car.heading);
                    const sideSlope = surface.slopeX * Math.cos(car.heading) - surface.slopeZ * Math.sin(car.heading);
                    const groundPitch = -Math.atan(forwardSlope);
                    const groundRoll = Math.atan(sideSlope * Math.cos(groundPitch));
                    car.bodyPitch = Math.max(-0.35, Math.min(0.35, car.bodyPitch + car.airPitch - groundPitch));
                    car.bodyRoll = Math.max(-0.25, Math.min(0.25, car.bodyRoll + car.airRoll - groundRoll));
                    car.landingStrength = Math.min(0.24, impactSpeed * 0.018);
                    car.landingTime = 0;
                    car.airborne = false;
                    car.verticalSpeed = 0;
                    car.pos.y = surface.height;
                }
            } else {
                car.pos.y = surface.height;
            }
            if (!car.airborne) car.groundVerticalSpeed = roadVerticalSpeed;
            alignCarToTrack(car);
        }

        function addBodyPivot(mesh) {
            const pivot = new THREE.Group();
            pivot.position.y = 0.6;
            const wheelPivots = new Set(mesh.wheels.map(wheel => wheel.steering));
            [...mesh.group.children].forEach(part => {
                if (!wheelPivots.has(part)) {
                    mesh.group.remove(part);
                    part.position.y -= pivot.position.y;
                    pivot.add(part);
                }
            });
            mesh.group.add(pivot);
            mesh.bodyPivot = pivot;
        }

        function spawnCars() {
            // Remove carros antigos
            cars.forEach(c => {
                const geometries = new Set();
                const materials = new Set();
                c.mesh.group.traverse(object => {
                    if (object.geometry) geometries.add(object.geometry);
                    if (object.material) {
                        const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
                        objectMaterials.forEach(material => materials.add(material));
                    }
                });
                scene.remove(c.mesh.group);
                geometries.forEach(geometry => geometry.dispose());
                materials.forEach(material => {
                    if (material.map) material.map.dispose();
                    material.dispose();
                });
            });
            cars = [];

            const playerPreset = CAR_PRESETS[selectedCarIndex];
            const gridConfigs = [
                { isPlayer: true, name: 'VOCÊ', presetIndex: selectedCarIndex, color: playerPreset.color, accent: playerPreset.accent, slot: 3, maxSpeed: playerPreset.maxSpeed, accel: playerPreset.accel, handling: playerPreset.handling },
                { isPlayer: false, name: 'Rival 1', presetIndex: 0, color: CAR_PRESETS[0].color, accent: CAR_PRESETS[0].accent, slot: 0, maxSpeed: 49, accel: 26, handling: 2.2, laneOffset: -4.2 },
                { isPlayer: false, name: 'Rival 2', presetIndex: 1, color: CAR_PRESETS[1].color, accent: CAR_PRESETS[1].accent, slot: 1, maxSpeed: 52, accel: 27, handling: 2.2, laneOffset: 4.2 },
                { isPlayer: false, name: 'Rival 3', presetIndex: 2, color: CAR_PRESETS[2].color, accent: CAR_PRESETS[2].accent, slot: 2, maxSpeed: 55, accel: 28, handling: 2.2, laneOffset: -3.5 }
            ];

            gridConfigs.forEach(cfg => {
                const startSeg = (TRACK_SEGMENTS - 4 - Math.floor(cfg.slot / 2) * 4) % TRACK_SEGMENTS;
                const p = trackPoints[startSeg];
                const n = trackNormals[startSeg];
                const tan = trackTangents[startSeg];
                const lane = (cfg.slot % 2 === 0 ? -4.5 : 4.5);

                const meshObj = createCarMesh(cfg.color, cfg.accent, cfg.presetIndex);
                addBodyPivot(meshObj);
                meshObj.group.position.set(p.x + n.x * lane, p.y, p.z + n.z * lane);
                const heading = Math.atan2(tan.x, tan.z);
                meshObj.group.rotation.y = heading;
                scene.add(meshObj.group);

                const car = {
                    ...cfg,
                    mesh: meshObj,
                    pos: meshObj.group.position,
                    heading,
                    speed: 0,
                    steering: 0,
                    bodyRoll: 0,
                    bodyPitch: 0,
                    airborne: false,
                    verticalSpeed: 0,
                    groundVerticalSpeed: 0,
                    airPitch: 0,
                    airRoll: 0,
                    jumpLock: 0,
                    landingStrength: 0,
                    landingTime: 1,
                    nitro: 100,
                    isNitro: false,
                    segment: startSeg,
                    lap: 1,
                    passedHalfway: false,
                    finished: false,
                    finishTime: 0,
                    lapStartTime: 0,
                    bestLap: Infinity,
                    progress: -cfg.slot * 0.01,
                    boostCooldown: 0,
                    boostTime: 0,
                    collisionHalfWidth: cfg.presetIndex === 0 ? 1.8 : 1.55,
                    collisionHalfLength: cfg.presetIndex === 0 ? 2.55 : 2.4,
                    aiTargetOffset: cfg.laneOffset || 0
                };
                alignCarToTrack(car);
                cars.push(car);
                if (cfg.isPlayer) playerCar = car;
            });
            updateCarPreview();
            Scatter.apply(trackGroup, trackPoints, trackRights, HALF_WIDTH, selectedTrack);
            PBR.apply(renderer, scene, trackGroup, hemiLight, selectedTrack);
            Sky.apply(renderer, scene, trackGroup, selectedTrack);
            Lamps.setup(scene, trackGroup, selectedTrack);
            Reflexo.addPuddles(trackGroup, trackPoints, trackRights, HALF_WIDTH);
            const enableShadows = cast => object => {
                if (!object.isMesh || object.material.transparent || object.material.isMeshBasicMaterial) return;
                object.receiveShadow = true;
                if (cast) object.castShadow = true;
            };
            trackGroup.traverse(enableShadows(false));
            cars.forEach(car => car.mesh.group.traverse(enableShadows(true)));
        }

        /* =====================================================================
           CONTROLES (PC + Mobile Touch)
        ====================================================================== */
        const keys = { up: false, down: false, left: false, right: false, nitro: false };
        const touchKeys = { up: false, down: false, left: false, right: false, nitro: false };
        const touchPointers = new Map();

        function clearControls() {
            Object.keys(keys).forEach(key => { keys[key] = false; touchKeys[key] = false; });
            touchPointers.forEach(pointers => pointers.clear());
            document.querySelectorAll('.touch-btn.active').forEach(button => button.classList.remove('active'));
        }

        window.addEventListener('keydown', e => {
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
                e.preventDefault();
            }
            if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.up = true;
            if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.down = true;
            if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.left = true;
            if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.right = true;
            if (e.code === 'Space') keys.nitro = true;
            if (e.code === 'KeyR' && gameState === 'racing') resetPlayerOnTrack();
            if (e.code === 'Escape' && !document.getElementById('settings-screen').classList.contains('hidden')) {
                closeSettings();
            } else if ((e.code === 'KeyP' || e.code === 'Escape') &&
                document.getElementById('settings-screen').classList.contains('hidden') &&
                (gameState === 'racing' || gameState === 'paused')) {
                togglePause();
            }
        });

        window.addEventListener('keyup', e => {
            if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.up = false;
            if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.down = false;
            if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.left = false;
            if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.right = false;
            if (e.code === 'Space') keys.nitro = false;
        });

        function bindTouchBtn(id, keyName) {
            const el = document.getElementById(id);
            const pointers = new Set();
            touchPointers.set(keyName, pointers);
            el.addEventListener('pointerdown', e => {
                e.preventDefault();
                if (gameState !== 'racing' && gameState !== 'countdown') return;
                pointers.add(e.pointerId);
                touchKeys[keyName] = true;
                el.classList.add('active');
                el.setPointerCapture(e.pointerId);
                sound.init();
            });
            const release = e => {
                pointers.delete(e.pointerId);
                touchKeys[keyName] = pointers.size > 0;
                el.classList.toggle('active', touchKeys[keyName]);
            };
            el.addEventListener('pointerup', release);
            el.addEventListener('pointercancel', release);
            el.addEventListener('lostpointercapture', release);
        }
        bindTouchBtn('btn-left', 'left');
        bindTouchBtn('btn-right', 'right');
        bindTouchBtn('btn-gas', 'up');
        bindTouchBtn('btn-brake', 'down');
        bindTouchBtn('btn-nitro', 'nitro');
        window.addEventListener('blur', clearControls);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) clearControls();
        });

        function resetPlayerOnTrack() {
            if (!playerCar) return;
            const p = trackPoints[playerCar.segment];
            const tan = trackTangents[playerCar.segment];
            playerCar.pos.copy(p);
            playerCar.heading = Math.atan2(tan.x, tan.z);
            playerCar.speed = 0;
            playerCar.airborne = false;
            playerCar.verticalSpeed = 0;
            playerCar.groundVerticalSpeed = 0;
            playerCar.airPitch = 0;
            playerCar.airRoll = 0;
            playerCar.jumpLock = 0;
            playerCar.landingStrength = 0;
            playerCar.landingTime = 1;
            playerCar.bodyPitch = 0;
            playerCar.bodyRoll = 0;
            playerCar.mesh.bodyPivot.position.y = 0.6;
            playerCar.mesh.bodyPivot.rotation.set(0, 0, 0);
            alignCarToTrack(playerCar);
            chaseHeading = playerCar.heading;
            chaseHeight = null;
            chaseLookHeight = null;
            jumpCameraFollow = false;
            jumpCameraRecovery = 0;
        }

        /* =====================================================================
           FÍSICA, IA E ATUALIZAÇÃO POR FRAME
        ====================================================================== */
        function updateCarProgress(car) {
            const prevSeg = car.segment;
            car.segment = findNearestSegment(car.pos, car.segment);

            // Detecta passagem pela metade da pista para validar volta
            if (car.segment > TRACK_SEGMENTS * 0.35 && car.segment < TRACK_SEGMENTS * 0.65) {
                car.passedHalfway = true;
            }

            // Detecta cruzamento da linha de chegada
            if (car.passedHalfway && prevSeg > TRACK_SEGMENTS - 25 && car.segment < 25) {
                car.passedHalfway = false;
                const lapTime = raceTime - car.lapStartTime;
                car.lapStartTime = raceTime;
                if (lapTime < car.bestLap && lapTime > 5) {
                    car.bestLap = lapTime;
                }

                if (car.lap < selectedLaps) {
                    car.lap++;
                    if (car.isPlayer) {
                        showToast(car.lap === selectedLaps ? 'ÚLTIMA VOLTA!' : `VOLTA ${car.lap}!`);
                        sound.playBeep(784, 0.22, 'triangle', 0.14);
                    }
                } else if (!car.finished) {
                    car.finished = true;
                    car.finishTime = raceTime;
                    if (car.isPlayer) {
                        finishRace();
                    }
                }
            }

            car.progress = (car.lap - 1) + (car.segment / TRACK_SEGMENTS);
        }

        function keepCarOnTrack(car) {
            const center = trackPoints[car.segment];
            const normal = trackNormals[car.segment];
            const rel = car.pos.clone().sub(center);
            const lateral = rel.dot(normal);
            const maxLat = HALF_WIDTH - 1.5;

            if (Math.abs(lateral) > maxLat) {
                const sign = Math.sign(lateral);
                const push = lateral - sign * maxLat;
                car.pos.addScaledVector(normal, -push);
                car.speed *= 0.92; // Rebote suave sem travar
            }
        }

        let lastCollisionSound = -Infinity;

        function resolveCarCollision(a, b) {
            if (Math.abs(a.pos.y - b.pos.y) > 2.8) return false;
            const forwardA = { x: Math.sin(a.heading), z: Math.cos(a.heading) };
            const forwardB = { x: Math.sin(b.heading), z: Math.cos(b.heading) };
            const rightA = { x: forwardA.z, z: -forwardA.x };
            const rightB = { x: forwardB.z, z: -forwardB.x };
            const dx = b.pos.x - a.pos.x;
            const dz = b.pos.z - a.pos.z;
            let smallestOverlap = Infinity;
            let normalX = 0;
            let normalZ = 0;

            for (const axis of [forwardA, rightA, forwardB, rightB]) {
                const distance = dx * axis.x + dz * axis.z;
                const radiusA = a.collisionHalfLength * Math.abs(forwardA.x * axis.x + forwardA.z * axis.z) +
                    a.collisionHalfWidth * Math.abs(rightA.x * axis.x + rightA.z * axis.z);
                const radiusB = b.collisionHalfLength * Math.abs(forwardB.x * axis.x + forwardB.z * axis.z) +
                    b.collisionHalfWidth * Math.abs(rightB.x * axis.x + rightB.z * axis.z);
                const overlap = radiusA + radiusB - Math.abs(distance);
                if (overlap <= 0) return false;
                if (overlap < smallestOverlap) {
                    smallestOverlap = overlap;
                    const direction = distance < 0 ? -1 : 1;
                    normalX = axis.x * direction;
                    normalZ = axis.z * direction;
                }
            }

            const correction = (smallestOverlap + 0.01) / 2;
            a.pos.x -= normalX * correction;
            a.pos.z -= normalZ * correction;
            b.pos.x += normalX * correction;
            b.pos.z += normalZ * correction;

            const relativeSpeed = (forwardB.x * b.speed - forwardA.x * a.speed) * normalX +
                (forwardB.z * b.speed - forwardA.z * a.speed) * normalZ;
            if (relativeSpeed < 0) {
                const impulse = -relativeSpeed * (1 + 0.18) / 2;
                a.speed -= impulse * (forwardA.x * normalX + forwardA.z * normalZ);
                b.speed += impulse * (forwardB.x * normalX + forwardB.z * normalZ);
                a.speed = Math.max(-16, Math.min(a.maxSpeed * 1.32, a.speed));
                b.speed = Math.max(-16, Math.min(b.maxSpeed * 1.32, b.speed));
                if ((a.isPlayer || b.isPlayer) && relativeSpeed < -6 && raceTime - lastCollisionSound > 0.3) {
                    sound.playBeep(100, 0.12, 'sawtooth', 0.07);
                    lastCollisionSound = raceTime;
                }
            }
            return true;
        }

        function resolveCarCollisions() {
            for (let pass = 0; pass < 2; pass++) {
                for (let i = 0; i < cars.length; i++) {
                    for (let j = i + 1; j < cars.length; j++) {
                        if (resolveCarCollision(cars[i], cars[j])) {
                            keepCarOnTrack(cars[i]);
                            keepCarOnTrack(cars[j]);
                            alignCarToTrack(cars[i]);
                            alignCarToTrack(cars[j]);
                        }
                    }
                }
            }
        }

        function updateCar(car, dt) {
            const previousSpeed = car.speed;
            if (car.boostCooldown > 0) car.boostCooldown -= dt;
            if (car.boostTime > 0) car.boostTime -= dt;

            // Verifica faixas de boost (Nitro)
            for (let i = 0; i < boostPads.length; i++) {
                const pad = boostPads[i];
                if (car.pos.distanceTo(pad.pos) < pad.radius && car.boostCooldown <= 0) {
                    car.nitro = Math.min(100, car.nitro + 35);
                    car.speed = Math.max(car.speed, car.maxSpeed * 1.15);
                    car.boostCooldown = 1.2;
                    car.boostTime = 1.2;
                    if (car.isPlayer) {
                        sound.playBoostPickup();
                        showToast('TURBO +35%!');
                    }
                }
            }

            let throttle = 0;
            let steer = 0;
            let usingNitro = false;

            if (car.isPlayer && !car.finished) {
                if (keys.up || touchKeys.up) throttle += 1;
                if (keys.down || touchKeys.down) throttle -= 1;
                if (keys.left || touchKeys.left) steer += 1;
                if (keys.right || touchKeys.right) steer -= 1;
                if ((keys.nitro || touchKeys.nitro) && car.nitro > 1 && throttle >= 0) {
                    usingNitro = true;
                    car.nitro = Math.max(0, car.nitro - 28 * dt);
                } else {
                    car.nitro = Math.min(100, car.nitro + 4.5 * dt);
                }
            } else {
                // IA seguindo waypoints com leve variação
                const lookAhead = 7;
                const targetIdx = (car.segment + lookAhead) % TRACK_SEGMENTS;
                const tp = trackPoints[targetIdx].clone().addScaledVector(trackNormals[targetIdx], car.aiTargetOffset);
                const dx = tp.x - car.pos.x;
                const dz = tp.z - car.pos.z;
                const targetAngle = Math.atan2(dx, dz);
                let diff = targetAngle - car.heading;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;

                steer = Math.max(-1, Math.min(1, diff * 2.2));
                throttle = Math.abs(diff) > 0.65 ? 0.55 : 0.95;
            }

            car.steering += (steer - car.steering) * (1 - Math.exp(-8 * dt));
            steer = car.steering;
            car.isNitro = usingNitro || car.boostTime > 0;
            const effectiveMaxSpeed = car.maxSpeed * (usingNitro ? 1.32 : car.boostTime > 0 ? 1.15 : 1);
            const effectiveAccel = (usingNitro ? car.accel * 1.65 : car.accel) * (car.airborne && !usingNitro ? 0.3 : 1);

            if (throttle > 0) {
                car.speed += effectiveAccel * throttle * dt;
            } else if (throttle < 0) {
                car.speed += car.accel * (car.airborne ? 0.3 : 1.2) * throttle * dt;
            } else {
                // Atrito natural
                car.speed *= Math.pow(car.airborne ? 0.96 : 0.28, dt);
            }

            car.speed = Math.max(-16, Math.min(effectiveMaxSpeed, car.speed));

            // Direção proporcional à velocidade
            if (Math.abs(car.speed) > 0.5) {
                const dirSign = car.speed >= 0 ? 1 : -1;
                const turnFactor = Math.min(1, Math.abs(car.speed) / 14);
                car.heading += steer * car.handling * turnFactor * dirSign * (car.airborne ? 0.35 : 1) * dt;
            }

            // Movimento
            const previousRoadHeight = getTrackSurface(car.pos, car.segment).height;
            car.pos.x += Math.sin(car.heading) * car.speed * dt;
            car.pos.z += Math.cos(car.heading) * car.speed * dt;

            const previousSegment = car.segment;
            keepCarOnTrack(car);
            updateCarProgress(car);
            updateCarHeight(car, previousSegment, previousRoadHeight, dt);

            // Atualiza malha 3D
            const speedRatio = Math.min(1, Math.abs(car.speed) / car.maxSpeed);
            const targetRoll = steer * speedRatio * 0.09;
            const acceleration = Math.max(-1, Math.min(1, (car.speed - previousSpeed) / (car.accel * dt)));
            car.landingTime += dt;
            const landingDecay = Math.exp(-8 * car.landingTime);
            const targetPitch = -acceleration * 0.025;
            const bodySmoothing = 1 - Math.exp(-6 * dt);
            car.bodyRoll += (targetRoll - car.bodyRoll) * bodySmoothing;
            car.bodyPitch += (targetPitch - car.bodyPitch) * bodySmoothing;
            car.mesh.bodyPivot.rotation.set(car.bodyPitch, 0, car.bodyRoll);
            const suspension = (car.airborne ? 0.08 : 0) -
                car.landingStrength * landingDecay * Math.cos(14 * car.landingTime);
            car.mesh.bodyPivot.position.y += (0.6 + suspension - car.mesh.bodyPivot.position.y) * (1 - Math.exp(-16 * dt));
            car.mesh.tailMat.color.setHex(throttle < 0 ? 0xff2222 : 0x7f1d1d);
            car.mesh.flames.forEach(f => { f.visible = car.isNitro; });

            // Gira rodas e esterça as dianteiras
            car.mesh.wheels.forEach((w, i) => {
                w.rolling.rotation.x += car.speed * dt * 0.45;
                if (i < 2) {
                    const targetAngle = steer * 0.4;
                    w.steering.rotation.y += (targetAngle - w.steering.rotation.y) * (1 - Math.exp(-8 * dt));
                }
            });
        }

        function getPlayerPosition() {
            const sorted = [...cars].sort((a, b) => {
                if (a.finished && b.finished) return a.finishTime - b.finishTime;
                if (a.finished) return -1;
                if (b.finished) return 1;
                return b.progress - a.progress;
            });
            return sorted.findIndex(c => c.isPlayer) + 1;
        }

        /* =====================================================================
           CÂMERA, HUD E MINI-MAPA 2D
        ====================================================================== */
        let chaseHeading = null;
        let chaseHeight = null;
        let chaseLookHeight = null;
        let jumpCameraFollow = false;
        let jumpCameraRecovery = 0;

        function updateCamera(dt) {
            if (!playerCar) return;
            if (gameState === 'home' || gameState === 'menu') {
                const t = performance.now() * 0.00025;
                const p = trackPoints[0];
                camera.position.set(p.x + Math.cos(t) * 24, p.y + 10, p.z + Math.sin(t) * 24);
                camera.lookAt(p.x, p.y + 1.5, p.z);
                return;
            }

            if (chaseHeading === null) chaseHeading = playerCar.heading;
            const delta = Math.atan2(Math.sin(playerCar.heading - chaseHeading), Math.cos(playerCar.heading - chaseHeading));
            chaseHeading += delta * (1 - Math.exp(-5 * dt));
            const remaining = Math.atan2(Math.sin(playerCar.heading - chaseHeading), Math.cos(playerCar.heading - chaseHeading));
            if (Math.abs(remaining) > 0.38) {
                chaseHeading = playerCar.heading - Math.sign(remaining) * 0.38;
            }
            const dist = 11.5;
            const height = 5.4;
            const targetHeight = playerCar.pos.y + height;
            const targetLookHeight = playerCar.pos.y + 1.4 - Math.tan(playerCar.mesh.group.rotation.x) * 7;
            if (chaseHeight === null) chaseHeight = targetHeight;
            if (chaseLookHeight === null) chaseLookHeight = targetLookHeight;
            if (playerCar.airborne) {
                jumpCameraFollow = true;
                jumpCameraRecovery = 0;
            } else if (jumpCameraFollow) {
                jumpCameraRecovery += dt;
            }
            if (jumpCameraFollow) {
                const smoothing = 7 + 30 * Math.min(1, jumpCameraRecovery / 0.5);
                const blend = 1 - Math.exp(-smoothing * dt);
                chaseHeight += (targetHeight - chaseHeight) * blend;
                chaseLookHeight += (targetLookHeight - chaseLookHeight) * blend;
                if (!playerCar.airborne && (jumpCameraRecovery >= 0.5 ||
                    (Math.abs(targetHeight - chaseHeight) < 0.05 && Math.abs(targetLookHeight - chaseLookHeight) < 0.05))) {
                    jumpCameraFollow = false;
                    chaseHeight = targetHeight;
                    chaseLookHeight = targetLookHeight;
                }
            } else {
                chaseHeight = targetHeight;
                chaseLookHeight = targetLookHeight;
            }
            camera.position.set(
                playerCar.pos.x - Math.sin(chaseHeading) * dist,
                Math.max(chaseHeight, playerCar.pos.y + 3.4),
                playerCar.pos.z - Math.cos(chaseHeading) * dist
            );
            camera.lookAt(
                playerCar.pos.x + Math.sin(playerCar.heading) * 7,
                chaseLookHeight,
                playerCar.pos.z + Math.cos(playerCar.heading) * 7
            );
            camera.rotateZ(-playerCar.bodyRoll * 0.25);

            if (camera.fov !== 65) {
                camera.fov = 65;
                camera.updateProjectionMatrix();
            }

            // Linhas de velocidade
            document.getElementById('speed-lines').style.opacity = playerCar.isNitro ? '1' : '0';
        }

        const minimapCanvas = document.getElementById('minimap-canvas');
        const mCtx = minimapCanvas.getContext('2d');
        function getTrackBounds(points) {
            return {
                minX: Math.min(...points.map(point => point.x)),
                maxX: Math.max(...points.map(point => point.x)),
                minZ: Math.min(...points.map(point => point.z)),
                maxZ: Math.max(...points.map(point => point.z))
            };
        }

        let trackBounds = getTrackBounds(trackPoints);
        let updateTrackScenery = null;
        const trackSets = {
            canyon: {
                group: trackGroup, segments: TRACK_SEGMENTS, width: TRACK_WIDTH, points: trackPoints, tangents: trackTangents,
                normals: trackNormals, rights: trackRights, ramps, boostPads, bounds: trackBounds, update: null
            }
        };

        function selectTrack(id) {
            if (id === selectedTrack) return;
            if (!['canyon', 'nebula', 'nightmare', 'coast'].includes(id)) throw new Error(`Pista desconhecida: ${id}`);
            const previousId = selectedTrack;
            const previous = trackSets[previousId];
            if (!trackSets[id]) {
                selectedTrack = id;
                trackGroup = new THREE.Group();
                const nightmare = id === 'nightmare';
                const coast = id === 'coast';
                TRACK_SEGMENTS = coast ? 480 : nightmare ? 420 : 400;
                TRACK_WIDTH = nightmare ? 20 : 22;
                HALF_WIDTH = TRACK_WIDTH / 2;
                ramps = coast ? [{ index: 378, height: 6.2, label: 'MEGA RAMPA' }] :
                    nightmare ? [{ index: 304, height: 5.5, label: 'MEGA SALTO' }] :
                    [{ index: 288, height: 6.2, label: 'SALTO ORBITAL' }];
                boostPads = [];
                const controlPoints = (coast ? [
                    [-40, 14, 255], [110, 14, 255], [245, 14, 255], [365, 22, 130],
                    [410, 32, -80], [335, 34, -275], [195, 24, -265], [40, 24, -235],
                    [-125, 22, -220], [-280, 22, -135], [-345, 26, 25], [-285, 18, 165],
                    [-175, 14, 248]
                ] : nightmare ? [
                    [0, 12, 165], [105, 12, 165], [205, 36, 105], [222, 48, -20],
                    [150, 22, -135], [48, 20, -165], [-55, 20, -165],
                    [-175, 38, -110], [-216, 22, 14], [-170, 14, 125], [-85, 12, 162]
                ] : [
                    [0, 6, 175], [120, 6, 175], [220, 26, 110], [238, 44, -20],
                    [165, 46, -145], [45, 38, -175], [-90, 36, -162],
                    [-212, 18, -90], [-226, 8, 35], [-170, 14, 145], [-85, 8, 175]
                ]).map(point => new THREE.Vector3(...point));
                if (coast) controlPoints.forEach(point => {
                    point.y = Math.max(point.y, getCoastalTerrainHeight(point.x, point.z) + 4, 4);
                });
                const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
                try {
                    sampleTrack(curve, t => {
                        if (coast) return 0;
                        if (nightmare) {
                            if (t > 0.14 && t < 0.30) return Math.sin((t - 0.14) / 0.16 * Math.PI) * 0.32;
                            if (t > 0.62 && t < 0.74) return Math.sin((t - 0.62) / 0.12 * Math.PI) * -0.24;
                            return 0;
                        }
                        if (t > 0.12 && t < 0.27) return Math.sin((t - 0.12) / 0.15 * Math.PI) * 0.34;
                        if (t > 0.60 && t < 0.75) return Math.sin((t - 0.60) / 0.15 * Math.PI) * 0.26;
                        return 0;
                    }, coast ? (point, tangent) => {
                        const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
                        return Math.max(4, ...[-HALF_WIDTH, 0, HALF_WIDTH].map(offset =>
                            getCoastalTerrainHeight(point.x + right.x * offset, point.z + right.z * offset) + 5));
                    } : null);
                    buildTrackMesh();
                    buildStartLine();
                    buildBoostPads();
                    const update = coast ?
                        buildCoastalScenery(trackGroup, trackPoints, trackRights, HALF_WIDTH, ramps[0].index) : nightmare ?
                        buildNightmareScenery(trackGroup, trackPoints, trackRights, HALF_WIDTH, trackOrientation) :
                        buildNebulaScenery(trackGroup, trackPoints, trackRights, HALF_WIDTH, trackOrientation);
                    trackSets[id] = {
                        group: trackGroup, segments: TRACK_SEGMENTS, width: TRACK_WIDTH, points: trackPoints, tangents: trackTangents,
                        normals: trackNormals, rights: trackRights, ramps, boostPads, bounds: getTrackBounds(trackPoints), update
                    };
                    scene.add(trackGroup);
                } catch (error) {
                    selectedTrack = previousId;
                    trackGroup = previous.group;
                    TRACK_SEGMENTS = previous.segments;
                    TRACK_WIDTH = previous.width;
                    HALF_WIDTH = TRACK_WIDTH / 2;
                    trackPoints = previous.points;
                    trackTangents = previous.tangents;
                    trackNormals = previous.normals;
                    trackRights = previous.rights;
                    ramps = previous.ramps;
                    boostPads = previous.boostPads;
                    throw error;
                }
            }
            const track = trackSets[id];
            previous.group.visible = false;
            track.group.visible = true;
            selectedTrack = id;
            trackGroup = track.group;
            TRACK_SEGMENTS = track.segments;
            TRACK_WIDTH = track.width;
            HALF_WIDTH = TRACK_WIDTH / 2;
            trackPoints = track.points;
            trackTangents = track.tangents;
            trackNormals = track.normals;
            trackRights = track.rights;
            ramps = track.ramps;
            boostPads = track.boostPads;
            trackBounds = track.bounds;
            updateTrackScenery = track.update;

            const space = id === 'nebula';
            const nightmare = id === 'nightmare';
            const coast = id === 'coast';
            scene.background.setHex(space ? 0x0b051d : nightmare ? 0x130616 : coast ? 0x38bdf8 : 0x56b4e9);
            scene.fog.color.setHex(space ? 0x160a33 : nightmare ? 0x1b081e : coast ? 0xcbe8f8 : 0xead0b3);
            hemiLight.color.setHex(space ? 0x8be9fd : nightmare ? 0xfda4af : coast ? 0xdff4ff : 0xfff6e5);
            hemiLight.groundColor.setHex(space ? 0x3b126b : nightmare ? 0x2e1042 : coast ? 0x4b7752 : 0x9c5a3c);
            dirLight.color.setHex(space ? 0xf0abfc : nightmare ? 0xffedd5 : 0xfff2cc);
            dirLight.position.set(nightmare ? -180 : 180, nightmare ? 220 : 210, nightmare ? -240 : 130);
            sunOffset.copy(dirLight.position);
            camera.far = coast ? 3400 : space ? 2600 : nightmare ? 2000 : 1400;
            camera.updateProjectionMatrix();
            applyQualitySettings(selectedQuality);
            spawnCars();
            chaseHeading = playerCar.heading;
            chaseHeight = null;
            chaseLookHeight = null;
            jumpCameraFollow = false;
            jumpCameraRecovery = 0;
        }

        function drawMinimap() {
            const w = minimapCanvas.width;
            const h = minimapCanvas.height;
            mCtx.clearRect(0, 0, w, h);

            const scale = Math.min((w - 16) / (trackBounds.maxX - trackBounds.minX), (h - 16) / (trackBounds.maxZ - trackBounds.minZ));
            const cx = w / 2 - (trackBounds.minX + trackBounds.maxX) * scale / 2;
            const cy = h / 2 - (trackBounds.minZ + trackBounds.maxZ) * scale / 2;

            // Traçado da pista
            mCtx.beginPath();
            for (let i = 0; i < TRACK_SEGMENTS; i += 3) {
                const p = trackPoints[i];
                const x = cx + p.x * scale;
                const y = cy + p.z * scale;
                if (i === 0) mCtx.moveTo(x, y);
                else mCtx.lineTo(x, y);
            }
            mCtx.closePath();
            mCtx.strokeStyle = 'rgba(255,255,255,0.35)';
            mCtx.lineWidth = 6;
            mCtx.stroke();

            // Pontos dos carros
            cars.forEach(c => {
                const x = cx + c.pos.x * scale;
                const y = cy + c.pos.z * scale;
                mCtx.beginPath();
                mCtx.arc(x, y, c.isPlayer ? 4.2 : 3, 0, Math.PI * 2);
                mCtx.fillStyle = c.isPlayer ? '#22d3ee' : '#' + c.color.toString(16).padStart(6, '0');
                mCtx.fill();
                if (c.isPlayer) {
                    mCtx.strokeStyle = '#ffffff';
                    mCtx.lineWidth = 1.5;
                    mCtx.stroke();
                }
            });
        }

        function formatTime(sec) {
            if (!isFinite(sec)) return '--:--.--';
            const mins = Math.floor(sec / 60);
            const rem = sec % 60;
            const s = Math.floor(rem);
            const cs = Math.floor((rem - s) * 100);
            return `${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
        }

        function updateHUD() {
            if (!playerCar) return;
            const kmh = Math.round(Math.abs(playerCar.speed) * 3.4);
            document.getElementById('hud-speed').textContent = kmh;
            document.getElementById('hud-speed-mobile').textContent = kmh;

            const nitroPct = Math.round(playerCar.nitro);
            document.getElementById('hud-nitro-pct').textContent = `${nitroPct}%`;
            document.getElementById('hud-nitro-bar').style.width = `${nitroPct}%`;
            document.getElementById('hud-nitro-bar-mobile').style.width = `${nitroPct}%`;

            const pos = getPlayerPosition();
            document.getElementById('hud-pos').innerHTML = `${pos}º<span class="text-sm text-slate-400">/4</span>`;
            document.getElementById('hud-lap').textContent = `${playerCar.lap} / ${selectedLaps}`;
            document.getElementById('hud-time').textContent = formatTime(raceTime);

            drawMinimap();
        }

        let toastTimeout = null;
        function showToast(msg) {
            const el = document.getElementById('hud-toast');
            el.textContent = msg;
            el.style.opacity = '1';
            clearTimeout(toastTimeout);
            toastTimeout = setTimeout(() => { el.style.opacity = '0'; }, 1600);
        }

        /* =====================================================================
           GERENCIAMENTO DE TELAS E FLUXO DO JOGO
        ====================================================================== */
        const homeScreen = document.getElementById('home-screen');
        const menuScreen = document.getElementById('menu-screen');
        const loadingScreen = document.getElementById('loading-screen');
        const loadingTitle = document.getElementById('loading-title');
        const loadingMessage = document.getElementById('loading-message');
        const loadingBackBtn = document.getElementById('loading-back-btn');
        const hudScreen = document.getElementById('hud-screen');
        const pauseScreen = document.getElementById('pause-screen');
        const finishScreen = document.getElementById('finish-screen');
        const countdownDisplay = document.getElementById('countdown-display');
        const countdownText = document.getElementById('countdown-text');

        const previewRenderer = new THREE.WebGLRenderer({
            canvas: document.getElementById('car-preview'),
            alpha: true,
            antialias: true
        });
        previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
        previewRenderer.setSize(320, 192, false);
        const previewScene = new THREE.Scene();
        const previewCamera = new THREE.PerspectiveCamera(35, 320 / 192, 0.1, 100);
        previewCamera.position.set(7.5, 4.5, 8);
        previewCamera.lookAt(0, 1, 0);
        previewCamera.zoom = 1.45;
        previewCamera.updateProjectionMatrix();
        previewScene.add(new THREE.HemisphereLight(0xffffff, 0x546074, 0.9));
        const previewLight = new THREE.DirectionalLight(0xffffff, 0.8);
        previewLight.position.set(3, 8, 5);
        previewScene.add(previewLight);
        let previewCar = null;

        function updateCarPreview() {
            if (previewCar) previewScene.remove(previewCar);
            previewCar = playerCar.mesh.group.clone();
            previewCar.position.set(0, 0, 0);
            previewCar.rotation.set(0, 0, 0);
            previewScene.add(previewCar);
            previewRenderer.render(previewScene, previewCamera);
        }

        function renderCarSelector() {
            const container = document.getElementById('car-selector');
            container.innerHTML = '';
            document.getElementById('selected-car-name').textContent = CAR_PRESETS[selectedCarIndex].name;
            CAR_PRESETS.forEach((car, idx) => {
                const selected = idx === selectedCarIndex;
                const card = document.createElement('button');
                card.type = 'button';
                card.setAttribute('aria-pressed', String(selected));
                card.className = `p-2.5 sm:p-3 rounded-2xl border text-left transition cursor-pointer ${
                    selected ? 'border-cyan-400 bg-cyan-500/15 shadow-[0_0_15px_rgba(6,182,212,0.3)]' : 'border-white/10 bg-black/35 hover:bg-white/10'
                }`;
                card.innerHTML = `
                    <div class="w-full h-16 sm:h-20 rounded-xl mb-2 overflow-hidden bg-white">
                        <img src="${car.image}" alt="" class="w-full h-full object-contain">
                    </div>
                    <div class="w-full h-1.5 rounded-full mb-2" style="background:${car.hex}"></div>
                    <div class="font-racing text-[10px] sm:text-xs font-bold text-white truncate">${car.name}</div>
                    <div class="mt-2 space-y-1 text-[9px] text-slate-300">
                        <div class="flex items-center gap-1.5"><span>VEL</span><div class="flex-1 h-1.5 bg-black/50 rounded-full overflow-hidden"><div class="h-full bg-orange-400" style="width:${car.stats.vel}%"></div></div></div>
                        <div class="flex items-center gap-1.5"><span>ACE</span><div class="flex-1 h-1.5 bg-black/50 rounded-full overflow-hidden"><div class="h-full bg-cyan-400" style="width:${car.stats.acc}%"></div></div></div>
                        <div class="flex items-center gap-1.5"><span>CTR</span><div class="flex-1 h-1.5 bg-black/50 rounded-full overflow-hidden"><div class="h-full bg-purple-400" style="width:${car.stats.ctrl}%"></div></div></div>
                    </div>
                `;
                card.onclick = () => {
                    selectedCarIndex = idx;
                    renderCarSelector();
                    spawnCars();
                };
                container.appendChild(card);
            });
        }
        renderCarSelector();

        document.querySelectorAll('.track-choice').forEach(button => {
            button.onclick = () => {
                const status = document.getElementById('track-status');
                try {
                    selectTrack(button.dataset.track);
                    document.querySelectorAll('.track-choice').forEach(option => {
                        option.setAttribute('aria-pressed', String(option.dataset.track === selectedTrack));
                    });
                    const names = { canyon: 'Mega Cânion', nebula: 'Nebulosa Violeta', nightmare: 'Pesadelo Circuit', coast: 'Costa 40 KM' };
                    status.textContent = `Pista selecionada: ${names[selectedTrack]}`;
                } catch (error) {
                    console.error('Não foi possível carregar a pista:', error);
                    status.textContent = 'Não foi possível carregar a pista. Tente novamente.';
                }
            };
        });

        document.querySelectorAll('.lap-btn').forEach(btn => {
            btn.onclick = () => {
                selectedLaps = parseInt(btn.dataset.laps, 10);
                document.querySelectorAll('.lap-btn').forEach(b => {
                    b.className = 'lap-btn py-2 rounded-xl text-sm font-bold border border-white/15 bg-white/5 hover:bg-white/10 transition';
                });
                btn.className = 'lap-btn py-2 rounded-xl text-sm font-bold border border-cyan-400 bg-cyan-500/25 text-cyan-200 transition';
            };
        });

        const settingsScreen = document.getElementById('settings-screen');
        const settingsStatus = document.getElementById('settings-status');
        const masterVolume = document.getElementById('volume-master');
        const musicVolume = document.getElementById('volume-music');
        let settingsOpener = null;

        function syncSettings() {
            masterVolume.value = Math.round(sound.volume * 100);
            musicVolume.value = Math.round(sound.musicVolume * 100);
            document.getElementById('volume-master-value').value = `${masterVolume.value}%`;
            document.getElementById('volume-music-value').value = `${musicVolume.value}%`;
            document.getElementById('icon-sound-on').classList.toggle('hidden', sound.muted);
            document.getElementById('icon-sound-off').classList.toggle('hidden', !sound.muted);
            document.getElementById('mute-btn').setAttribute('aria-pressed', String(sound.muted));
            document.querySelectorAll('.quality-btn').forEach(button => {
                const active = button.dataset.quality === selectedQuality;
                button.setAttribute('aria-pressed', String(active));
                if (!button.closest('.settings-options')) {
                    ['border-cyan-400', 'bg-cyan-500/25', 'text-cyan-200'].forEach(name => button.classList.toggle(name, active));
                    ['border-white/15', 'bg-white/5', 'hover:bg-white/10'].forEach(name => button.classList.toggle(name, !active));
                }
            });
        }

        function saveSettings() {
            try {
                localStorage.setItem('turbo-alagoas-settings', JSON.stringify({
                    quality: selectedQuality, volume: sound.volume, musicVolume: sound.musicVolume, muted: sound.muted
                }));
                settingsStatus.textContent = '';
            } catch (error) {
                console.warn('Não foi possível salvar as configurações:', error);
                settingsStatus.textContent = 'Não foi possível salvar as configurações neste navegador.';
            }
        }

        function loadSettings() {
            try {
                const saved = JSON.parse(localStorage.getItem('turbo-alagoas-settings') || '{}');
                if (['low', 'medium', 'high'].includes(saved.quality)) selectedQuality = saved.quality;
                if (typeof saved.volume === 'number' && Number.isFinite(saved.volume)) sound.volume = Math.max(0, Math.min(1, saved.volume));
                if (typeof saved.musicVolume === 'number' && Number.isFinite(saved.musicVolume)) sound.musicVolume = Math.max(0, Math.min(1, saved.musicVolume));
                if (typeof saved.muted === 'boolean') sound.muted = saved.muted;
            } catch (error) {
                console.warn('Não foi possível carregar as configurações:', error);
                settingsStatus.textContent = 'Não foi possível carregar as configurações salvas.';
            }
            applyQualitySettings(selectedQuality);
            syncSettings();
        }

        function openSettings(event) {
            settingsOpener = event.currentTarget;
            settingsScreen.classList.remove('hidden');
            document.getElementById('settings-close-btn').focus();
        }

        function closeSettings() {
            settingsScreen.classList.add('hidden');
            if (settingsOpener) settingsOpener.focus();
        }

        document.querySelectorAll('.quality-btn').forEach(button => {
            button.onclick = () => {
                applyQualitySettings(button.dataset.quality);
                syncSettings();
                saveSettings();
            };
        });
        masterVolume.addEventListener('input', () => {
            sound.volume = Number(masterVolume.value) / 100;
            sound.updateVolume();
            syncSettings();
            saveSettings();
        });
        musicVolume.addEventListener('input', () => {
            sound.musicVolume = Number(musicVolume.value) / 100;
            syncSettings();
            saveSettings();
        });
        document.getElementById('settings-home-btn').onclick = openSettings;
        document.getElementById('settings-pause-btn').onclick = openSettings;
        document.getElementById('settings-close-btn').onclick = closeSettings;
        document.getElementById('settings-done-btn').onclick = closeSettings;

        function openGarage() {
            gameState = 'menu';
            homeScreen.classList.add('hidden');
            menuScreen.classList.remove('hidden');
            menuScreen.classList.add('flex');
        }

        function startRace() {
            if (gameState === 'loading') return;
            sound.init();
            sound.updateEngine(0, false, false);
            gameState = 'loading';
            loadingTitle.textContent = 'PREPARANDO A CORRIDA';
            loadingMessage.textContent = 'Alinhando os carros na pista...';
            loadingBackBtn.hidden = true;
            loadingScreen.classList.remove('is-hidden');
            homeScreen.classList.add('hidden');
            menuScreen.classList.add('hidden');
            menuScreen.classList.remove('flex');
            finishScreen.classList.add('hidden');
            finishScreen.classList.remove('flex');
            pauseScreen.classList.add('hidden');
            pauseScreen.classList.remove('flex');
            hudScreen.classList.add('hidden');
            clearControls();

            requestAnimationFrame(() => requestAnimationFrame(() => {
                try {
                    spawnCars();
                    raceTime = 0;
                    lastCollisionSound = -Infinity;
                    chaseHeading = playerCar.heading;
                    chaseHeight = null;
                    chaseLookHeight = null;
                    jumpCameraFollow = false;
                    jumpCameraRecovery = 0;
                    countdownTimer = 3.2;
                    lastCountdownInt = 4;
                    countdownDisplay.classList.remove('hidden');
                    hudScreen.classList.remove('hidden');
                    gameState = 'countdown';
                    loadingScreen.classList.add('is-hidden');
                } catch (error) {
                    console.error('Não foi possível preparar a corrida:', error);
                    loadingTitle.textContent = 'NÃO FOI POSSÍVEL INICIAR';
                    loadingMessage.textContent = 'Ocorreu um erro ao preparar a corrida.';
                    loadingBackBtn.hidden = false;
                }
            }));
        }

        function togglePause() {
            if (gameState === 'racing') {
                gameState = 'paused';
                clearControls();
                pauseScreen.classList.remove('hidden');
                pauseScreen.classList.add('flex');
                sound.updateEngine(0, false, false);
            } else if (gameState === 'paused') {
                gameState = 'racing';
                pauseScreen.classList.add('hidden');
                pauseScreen.classList.remove('flex');
            }
        }

        function finishRace() {
            gameState = 'finished';
            sound.updateEngine(0, false, false);
            sound.playFinish();
            document.getElementById('speed-lines').style.opacity = '0';

            const pos = getPlayerPosition();
            document.getElementById('finish-pos').textContent = `${pos}º LUGAR`;
            document.getElementById('finish-subtitle').textContent =
                pos === 1 ? 'Vitória espetacular na corrida!' : 'Ótima corrida! Tente buscar o topo do pódio!';
            document.getElementById('finish-total-time').textContent = formatTime(playerCar.finishTime);
            document.getElementById('finish-best-lap').textContent = formatTime(playerCar.bestLap);

            hudScreen.classList.add('hidden');
            finishScreen.classList.remove('hidden');
            finishScreen.classList.add('flex');
        }

        function returnToMenu() {
            gameState = 'home';
            clearControls();
            sound.updateEngine(0, false, false);
            loadingScreen.classList.add('is-hidden');
            document.getElementById('speed-lines').style.opacity = '0';
            hudScreen.classList.add('hidden');
            pauseScreen.classList.add('hidden');
            pauseScreen.classList.remove('flex');
            finishScreen.classList.add('hidden');
            finishScreen.classList.remove('flex');
            menuScreen.classList.add('hidden');
            menuScreen.classList.remove('flex');
            homeScreen.classList.remove('hidden');
            spawnCars();
        }

        document.getElementById('open-garage-btn').onclick = openGarage;
        document.getElementById('garage-back-btn').onclick = returnToMenu;
        loadingBackBtn.onclick = returnToMenu;
        document.getElementById('controls-btn').onclick = event => {
            const info = document.getElementById('controls-info');
            const visible = info.classList.toggle('hidden') === false;
            event.currentTarget.setAttribute('aria-expanded', String(visible));
        };
        document.getElementById('start-btn').onclick = startRace;
        document.getElementById('pause-btn').onclick = togglePause;
        document.getElementById('resume-btn').onclick = togglePause;
        document.getElementById('restart-pause-btn').onclick = startRace;
        document.getElementById('menu-pause-btn').onclick = returnToMenu;
        document.getElementById('race-again-btn').onclick = startRace;
        document.getElementById('finish-menu-btn').onclick = returnToMenu;

        document.getElementById('mute-btn').onclick = () => {
            sound.init();
            sound.toggleMute();
            syncSettings();
            saveSettings();
        };

        /* =====================================================================
           LOOP PRINCIPAL
        ====================================================================== */
        let lastTime = 0;
        const frameInterval = 1000 / 40;
        let nextFrameTime = 0;

        function animate(now) {
            requestAnimationFrame(animate);
            if (now + 0.25 < nextFrameTime) return;
            const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
            lastTime = now;
            nextFrameTime += frameInterval;
            if (nextFrameTime <= now - frameInterval) nextFrameTime = now + frameInterval;
            if (updateTrackScenery) updateTrackScenery(dt, now);

            if (gameState === 'countdown') {
                countdownTimer -= dt;
                const currentInt = Math.ceil(countdownTimer);
                if (currentInt !== lastCountdownInt && currentInt >= 0) {
                    lastCountdownInt = currentInt;
                    countdownText.classList.remove('countdown-pop');
                    void countdownText.offsetWidth; // reflow
                    countdownText.classList.add('countdown-pop');
                    if (currentInt > 0) {
                        countdownText.textContent = currentInt;
                        sound.playBeep(440, 0.16, 'sine', 0.14);
                    } else {
                        countdownText.textContent = 'VAI!';
                        sound.playBeep(880, 0.35, 'triangle', 0.18);
                        gameState = 'racing';
                        setTimeout(() => countdownDisplay.classList.add('hidden'), 650);
                    }
                }
                updateHUD();
                updateCamera(dt);
                sound.updateEngine(0.1, false, true);
            } else if (gameState === 'racing') {
                const steps = Math.ceil(dt / (1 / 60));
                const step = dt / steps;
                for (let i = 0; i < steps && gameState === 'racing'; i++) {
                    raceTime += step;
                    cars.forEach(c => updateCar(c, step));
                    if (gameState === 'racing') resolveCarCollisions();
                }
                updateHUD();
                updateCamera(dt);
                sound.updateEngine(Math.abs(playerCar.speed) / playerCar.maxSpeed, playerCar.isNitro, gameState === 'racing');
            } else if (gameState === 'home' || gameState === 'menu') {
                updateCamera(dt);
                if (gameState === 'menu' && previewCar) {
                    previewCar.rotation.y += dt * 0.35;
                    previewRenderer.render(previewScene, previewCamera);
                }
            }

            sound.updateMusic(gameState === 'racing');
            if (playerCar) followShadows(playerCar.mesh.group.position);
            // aplica as opções de Configurações a cada quadro
            const fx = id => FX.on(id) ? selectedQuality : 'low';
            PBR.setQuality(fx('pbr'));
            dirLight.castShadow = FX.on('shadows');
            dirLight.shadow.radius = 3 * FX.value('shadows');
            scene.fog.density = (scene.userData.fog || 0.001) * FX.value('fog');
            Scatter.setAmount(FX.value('scatter'));
            Sky.setClouds(FX.value('clouds'));
            Lamps.update(camera, playerCar && playerCar.mesh.group, fx('lights'));
            if (gameState !== 'paused') Particles.update(dt, scene, camera, cars, selectedTrack, fx('particles'));
            Reflexo.render(renderer, scene, camera, trackGroup, selectedQuality);
            AO.render(renderer, scene, camera, fx('ao'));
            MotionBlur.render(renderer, camera, playerCar, gameState === 'racing', fx('blur'));
        }

        window.addEventListener('resize', () => {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(window.innerWidth, window.innerHeight);
        });

        window.onload = () => {
            loadSettings();
            spawnCars();
            lastTime = performance.now();
            nextFrameTime = lastTime + frameInterval;
            requestAnimationFrame(animate);
            loadingScreen.classList.add('is-hidden');
        };
    