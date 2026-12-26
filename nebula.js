function createNebulaRoadTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#17112e';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 64) {
        ctx.fillStyle = y % 128 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(0, y, 512, 62);
        ctx.fillStyle = 'rgba(0,243,255,0.14)';
        ctx.fillRect(0, y, 512, 2);
    }
    ctx.strokeStyle = 'rgba(192,132,252,0.16)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 12; row++) {
        for (let col = 0; col < 10; col++) {
            const x = col * 58 + (row % 2 === 0 ? 0 : 29);
            const y = row * 48;
            ctx.beginPath();
            for (let side = 0; side < 6; side++) {
                const angle = side * Math.PI / 3;
                const px = x + 22 * Math.cos(angle);
                const py = y + 22 * Math.sin(angle);
                if (side === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            }
            ctx.closePath();
            ctx.stroke();
        }
    }
    ctx.fillStyle = '#00f3ff';
    ctx.fillRect(0, 0, 22, 512);
    ctx.fillStyle = '#d946ef';
    ctx.fillRect(490, 0, 22, 512);
    ctx.fillStyle = '#8b5cf6';
    ctx.fillRect(32, 0, 8, 512);
    ctx.fillRect(472, 0, 8, 512);
    for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#00f3ff' : '#d946ef';
        ctx.fillRect(249, i * 128 + 18, 14, 76);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
}

function buildNebulaScenery(group, points, rights, halfWidth, trackOrientation) {
    function canvasTexture(width, height, paint) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        paint(canvas.getContext('2d'));
        return new THREE.CanvasTexture(canvas);
    }

    const skyTexture = canvasTexture(512, 512, ctx => {
        const gradient = ctx.createLinearGradient(0, 0, 512, 512);
        gradient.addColorStop(0, '#070314');
        gradient.addColorStop(0.32, '#1f0b42');
        gradient.addColorStop(0.65, '#461569');
        gradient.addColorStop(1, '#0a1230');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 512, 512);
        const colors = ['rgba(217,70,239,0.28)', 'rgba(124,58,237,0.26)', 'rgba(0,243,255,0.16)', 'rgba(168,85,247,0.24)'];
        for (let i = 0; i < 22; i++) {
            const x = Math.random() * 512;
            const y = Math.random() * 512;
            const radius = 55 + Math.random() * 145;
            const cloud = ctx.createRadialGradient(x, y, 4, x, y, radius);
            cloud.addColorStop(0, colors[i % colors.length]);
            cloud.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = cloud;
            ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        }
    });
    group.add(new THREE.Mesh(new THREE.SphereGeometry(1400, 32, 24),
        new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, fog: false })));

    function createStars(count, minRadius, maxRadius, size) {
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const palette = [0xffffff, 0x00f3ff, 0xd946ef, 0xc4b5fd].map(color => new THREE.Color(color));
        for (let i = 0; i < count; i++) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            const radius = minRadius + Math.random() * (maxRadius - minRadius);
            positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
            positions[i * 3 + 1] = radius * Math.cos(phi);
            positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
            const color = palette[Math.floor(Math.random() * palette.length)];
            colors[i * 3] = color.r;
            colors[i * 3 + 1] = color.g;
            colors[i * 3 + 2] = color.b;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const stars = new THREE.Points(geometry, new THREE.PointsMaterial({ size, vertexColors: true, fog: false }));
        group.add(stars);
        return stars;
    }
    createStars(800, 380, 720, 2.2);
    const farStars = createStars(1400, 720, 1250, 3.2);

    const cyanLight = new THREE.DirectionalLight(0x00f3ff, 0.9);
    cyanLight.position.set(-260, -40, -220);
    group.add(cyanLight);
    const fillLight = new THREE.PointLight(0xd946ef, 1.4, 520);
    fillLight.position.set(160, 90, -140);
    group.add(fillLight);

    const hullPositions = [];
    const hullIndices = [];
    for (let i = 0; i <= points.length; i++) {
        const index = i % points.length;
        const left = points[index].clone().addScaledVector(rights[index], -halfWidth);
        const right = points[index].clone().addScaledVector(rights[index], halfWidth);
        hullPositions.push(left.x, left.y, left.z, left.x, left.y - 2.6, left.z);
        hullPositions.push(right.x, right.y, right.z, right.x, right.y - 2.6, right.z);
        if (i < points.length) {
            const b = i * 4;
            hullIndices.push(b, b + 4, b + 1, b + 1, b + 4, b + 5);
            hullIndices.push(b + 2, b + 3, b + 6, b + 3, b + 7, b + 6);
        }
    }
    const hull = new THREE.BufferGeometry();
    hull.setAttribute('position', new THREE.Float32BufferAttribute(hullPositions, 3));
    hull.setIndex(hullIndices);
    hull.computeVertexNormals();
    group.add(new THREE.Mesh(hull, new THREE.MeshStandardMaterial({ color: 0x1a1038, roughness: 0.5, metalness: 0.65 })));

    const instanceCount = Math.ceil(points.length / 2);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 2.2, 0.45),
        new THREE.MeshStandardMaterial({ color: 0x26174a, metalness: 0.7, roughness: 0.3 }), instanceCount * 2);
    const rails = [0x00f3ff, 0xd946ef].map(color => new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.18, 1.3, 7.5),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 }), instanceCount
    ));
    const matrix = new THREE.Matrix4();
    const scale = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < points.length; i += 2) {
        const quaternion = trackOrientation(i);
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion);
        [-1, 1].forEach((side, sideIndex) => {
            const edge = points[i].clone().addScaledVector(rights[i], side * (halfWidth + 0.35));
            matrix.compose(edge.clone().addScaledVector(up, 1.1), quaternion, scale);
            posts.setMatrixAt(i + sideIndex, matrix);
            matrix.compose(edge.clone().addScaledVector(up, 1.35), quaternion, scale);
            rails[sideIndex].setMatrixAt(i / 2, matrix);
        });
    }
    group.add(posts, ...rails);

    const rings = [];
    const ringGeometry = new THREE.TorusGeometry(halfWidth + 1.15, 0.72, 8, 24, Math.PI);
    const glassMaterial = new THREE.MeshBasicMaterial({
        color: 0x00f3ff, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide
    });
    const glassPositions = [];
    const glassIndices = [];
    const glassSteps = 16;
    for (let i = 92; i <= 144; i++) {
        const orientation = trackOrientation(i);
        for (let j = 0; j <= glassSteps; j++) {
            const angle = j * Math.PI / glassSteps;
            const p = new THREE.Vector3(Math.cos(angle) * (halfWidth + 1.25), 0.2 + Math.sin(angle) * (halfWidth + 1.25), 0);
            p.applyQuaternion(orientation).add(points[i]);
            glassPositions.push(p.x, p.y, p.z);
            if (i < 144 && j < glassSteps) {
                const base = (i - 92) * (glassSteps + 1) + j;
                glassIndices.push(base, base + 1, base + glassSteps + 1, base + 1, base + glassSteps + 2, base + glassSteps + 1);
            }
        }
    }
    const glass = new THREE.BufferGeometry();
    glass.setAttribute('position', new THREE.Float32BufferAttribute(glassPositions, 3));
    glass.setIndex(glassIndices);
    glass.computeVertexNormals();
    group.add(new THREE.Mesh(glass, glassMaterial));
    for (let i = 92; i <= 144; i += 3) {
        const material = new THREE.MeshBasicMaterial({ color: (i / 3) % 2 < 1 ? 0x00f3ff : 0xd946ef });
        const ring = new THREE.Mesh(ringGeometry, material);
        ring.position.copy(points[i]);
        ring.quaternion.copy(trackOrientation(i));
        ring.translateY(0.2);
        group.add(ring);
        rings.push({ material, color: material.color.getHex(), phase: i * 0.28 });
    }

    const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x3b2c59, roughness: 0.85, metalness: 0.15 });
    const largeRock = new THREE.DodecahedronGeometry(28, 1);
    for (const index of [165, 225]) {
        const rock = new THREE.Mesh(largeRock, rockMaterial);
        rock.position.copy(points[index]);
        rock.position.y -= 28;
        rock.scale.set(1.38, 0.72, 1.38);
        group.add(rock);
    }
    const beamMaterial = new THREE.MeshBasicMaterial({ color: 0x00f3ff, transparent: true, opacity: 0.35 });
    const cableMaterial = new THREE.MeshBasicMaterial({ color: 0xd946ef, transparent: true, opacity: 0.75 });
    const ribGeometry = new THREE.BoxGeometry(halfWidth * 2 + 3.4, 0.36, 0.75);
    for (let i = 165; i <= 225; i += 2) {
        const q = trackOrientation(i);
        const rib = new THREE.Mesh(ribGeometry, beamMaterial);
        rib.position.copy(points[i]);
        rib.quaternion.copy(q);
        rib.translateY(-0.2);
        group.add(rib);
        if (i % 6 === 0) {
            for (const side of [-1, 1]) {
                const height = 11 + Math.sin((i - 165) / 60 * Math.PI) * 8;
                const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, height, 6), cableMaterial);
                beam.position.copy(points[i]).addScaledVector(rights[i], side * (halfWidth + 1));
                beam.quaternion.copy(q);
                beam.translateY(height / 2);
                group.add(beam);
            }
        }
    }

    const arrowTexture = canvasTexture(256, 512, ctx => {
        ctx.fillStyle = '#110a29';
        ctx.fillRect(0, 0, 256, 512);
        ctx.lineWidth = 22;
        ctx.lineJoin = 'round';
        for (let i = 0; i < 4; i++) {
            const y = 55 + i * 110;
            ctx.strokeStyle = i % 2 === 0 ? '#00f3ff' : '#d946ef';
            ctx.beginPath();
            ctx.moveTo(40, y + 55);
            ctx.lineTo(128, y);
            ctx.lineTo(216, y + 55);
            ctx.stroke();
        }
    });
    const jumpMarker = new THREE.Mesh(new THREE.PlaneGeometry(8, 6),
        new THREE.MeshBasicMaterial({ map: arrowTexture, side: THREE.DoubleSide }));
    jumpMarker.position.copy(points[288]);
    jumpMarker.position.y += 0.15;
    jumpMarker.quaternion.copy(trackOrientation(288));
    jumpMarker.rotateX(-Math.PI / 2);
    group.add(jumpMarker);

    const planetTexture = canvasTexture(512, 256, ctx => {
        const bands = ['#2e1065', '#5b21b6', '#86198f', '#d946ef', '#4c1d95', '#0e7490', '#3b0764'];
        for (let y = 0; y < 256; y += 16) {
            ctx.fillStyle = bands[(y / 16) % bands.length];
            ctx.fillRect(0, y, 512, 16);
        }
    });
    const planetGroup = new THREE.Group();
    planetGroup.position.set(-240, 130, -520);
    const planet = new THREE.Mesh(new THREE.SphereGeometry(135, 36, 28),
        new THREE.MeshStandardMaterial({ map: planetTexture, roughness: 0.72, metalness: 0.1 }));
    const planetRing = new THREE.Mesh(new THREE.RingGeometry(170, 270, 56),
        new THREE.MeshBasicMaterial({ color: 0xd946ef, side: THREE.DoubleSide, transparent: true, opacity: 0.42 }));
    planetRing.rotation.set(Math.PI / 2.35, 0.22, 0);
    planetGroup.add(planet, planetRing);
    group.add(planetGroup);

    const asteroids = [];
    const asteroidGeometry = new THREE.DodecahedronGeometry(1, 0);
    for (let i = 0; i < 72; i++) {
        const asteroid = new THREE.Mesh(asteroidGeometry, rockMaterial);
        const angle = Math.random() * Math.PI * 2;
        const distance = 285 + Math.random() * 210;
        asteroid.position.set(Math.cos(angle) * distance, (Math.random() - 0.5) * 200, Math.sin(angle) * distance);
        asteroid.scale.setScalar(4 + Math.random() * 14);
        asteroid.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        group.add(asteroid);
        asteroids.push(asteroid);
    }
    const satellites = [];
    for (const [x, y, z] of [[-70, 68, 42], [95, 86, -15], [12, 82, -98]]) {
        const satellite = new THREE.Group();
        satellite.position.set(x, y, z);
        satellite.add(new THREE.Mesh(new THREE.OctahedronGeometry(4.4, 0),
            new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.2 })));
        const panelGeometry = new THREE.BoxGeometry(11.5, 0.35, 4.2);
        const panelMaterial = new THREE.MeshBasicMaterial({ color: 0x00f3ff });
        for (const side of [-1, 1]) {
            const panel = new THREE.Mesh(panelGeometry, panelMaterial);
            panel.position.x = side * 8.8;
            satellite.add(panel);
        }
        group.add(satellite);
        satellites.push(satellite);
    }

    for (const signInfo of [
        { index: 46, side: 1, title: 'HYPER ZONE', sub: 'ANTI-GRAVIDADE', color: '#00f3ff' },
        { index: 152, side: -1, title: 'PONTE ESTELAR', sub: 'ÓRBITA LIVRE', color: '#d946ef' },
        { index: 274, side: 1, title: 'SALTO ORBITAL', sub: 'IMPULSO MÁXIMO', color: '#00f3ff' }
    ]) {
        const texture = canvasTexture(512, 192, ctx => {
            ctx.fillStyle = 'rgba(14,7,36,0.9)';
            ctx.fillRect(0, 0, 512, 192);
            ctx.strokeStyle = signInfo.color;
            ctx.lineWidth = 12;
            ctx.strokeRect(8, 8, 496, 176);
            ctx.fillStyle = signInfo.color;
            ctx.font = 'bold 44px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(signInfo.title, 256, 94, 470);
            ctx.fillStyle = '#e2e8f0';
            ctx.font = 'bold 22px sans-serif';
            ctx.fillText(signInfo.sub, 256, 142, 470);
        });
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(24, 9),
            new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide }));
        sign.position.copy(points[signInfo.index]).addScaledVector(rights[signInfo.index], signInfo.side * (halfWidth + 15));
        sign.position.y += 12;
        sign.lookAt(points[signInfo.index].x, sign.position.y, points[signInfo.index].z);
        group.add(sign);
    }

    return function updateNebula(dt, now) {
        planet.rotation.y += dt * 0.03;
        farStars.rotation.y += dt * 0.003;
        asteroids.forEach((asteroid, index) => {
            asteroid.rotation.x += dt * (index % 2 ? 0.08 : -0.08);
            asteroid.rotation.y += dt * 0.12;
        });
        satellites.forEach(satellite => { satellite.rotation.y += dt * 0.45; });
        rings.forEach(ring => {
            const pulse = 0.7 + 0.3 * Math.sin(now * 0.0045 + ring.phase);
            ring.material.color.setHex(ring.color).multiplyScalar(pulse);
        });
    };
}
