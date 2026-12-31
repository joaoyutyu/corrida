function getCoastalTerrainHeight(x, z) {
    let height = -8;
    const coastline = -30 + Math.sin(x * 0.0055) * 110 + Math.cos(x * 0.011) * 45;
    if (z > coastline - 180) height = -6 + Math.min(20, (z - coastline + 180) * 0.08);

    if (x > 25 && x < 245 && z < -95) {
        const distance = Math.abs(x - 135);
        if (distance < 105) height -= Math.pow(1 - distance / 105, 2) * 24;
    }

    const lighthouseDistance = Math.hypot(x - 355, z + 225);
    if (lighthouseDistance < 135) {
        height = Math.max(height, -6 + Math.pow(1 - lighthouseDistance / 135, 2) * 42);
    }
    const dunesDistance = Math.hypot(x + 280, z - 40);
    if (dunesDistance < 180) {
        height += (1 - dunesDistance / 180) * (11 + Math.sin(x * 0.03) * 4 + Math.cos(z * 0.028) * 4);
    }
    return height + Math.sin(x * 0.015) * Math.cos(z * 0.015) * 2;
}

function createCoastalRoadTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 6000; i++) {
        const value = 45 + Math.floor(Math.random() * 24);
        ctx.fillStyle = `rgb(${value},${value + 8},${value + 16})`;
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
    for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? '#f8fafc' : '#f97316';
        ctx.fillRect(0, i * 64, 30, 64);
        ctx.fillRect(482, i * 64, 30, 64);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(36, 0, 8, 512);
    ctx.fillRect(468, 0, 8, 512);
    ctx.fillStyle = '#fde047';
    for (let i = 0; i < 4; i++) ctx.fillRect(250, i * 128 + 18, 12, 74);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
}

function buildCoastalScenery(group, points, rights, halfWidth, rampIndex) {
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 32;
    skyCanvas.height = 256;
    const skyCtx = skyCanvas.getContext('2d');
    const skyGradient = skyCtx.createLinearGradient(0, 0, 0, 256);
    skyGradient.addColorStop(0, '#0284c7');
    skyGradient.addColorStop(0.45, '#38bdf8');
    skyGradient.addColorStop(0.75, '#bae6fd');
    skyGradient.addColorStop(1, '#fef3c7');
    skyCtx.fillStyle = skyGradient;
    skyCtx.fillRect(0, 0, 32, 256);
    group.add(new THREE.Mesh(new THREE.SphereGeometry(2100, 28, 18),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(skyCanvas), side: THREE.BackSide, fog: false })));

    const sun = new THREE.Mesh(new THREE.CircleGeometry(70, 32),
        new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false }));
    sun.position.set(620, 420, -980);
    sun.lookAt(0, 0, 0);
    group.add(sun);

    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400),
        new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.22, metalness: 0.18, transparent: true, opacity: 0.88 }));
    ocean.rotation.x = -Math.PI / 2;
    ocean.receiveShadow = true;
    ocean.userData.water = true;
    group.add(ocean);

    const terrainGeometry = new THREE.PlaneGeometry(1400, 1400, 110, 110);
    terrainGeometry.rotateX(-Math.PI / 2);
    const positions = terrainGeometry.attributes.position;
    const colors = [];
    const deep = new THREE.Color(0x0c4a6e);
    const sand = new THREE.Color(0xf2d194);
    const grass = new THREE.Color(0x3a8f4c);
    const rock = new THREE.Color(0x78716c);
    for (let i = 0; i < positions.count; i++) {
        const height = getCoastalTerrainHeight(positions.getX(i), positions.getZ(i));
        positions.setY(i, height);
        const color = height < -1.5 ? deep : height < 7.5 ? sand : height < 20 ? grass : rock;
        colors.push(color.r, color.g, color.b);
    }
    terrainGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    terrainGeometry.computeVertexNormals();
    const terrain = new THREE.Mesh(terrainGeometry,
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.04 }));
    terrain.receiveShadow = true;
    group.add(terrain);

    const wallPositions = [];
    const wallIndices = [];
    for (let i = 0; i <= points.length; i++) {
        const index = i % points.length;
        for (const side of [-1, 1]) {
            const edge = points[index].clone().addScaledVector(rights[index], side * halfWidth);
            wallPositions.push(edge.x, edge.y, edge.z, edge.x, edge.y - 2.8, edge.z);
        }
        if (i < points.length) {
            const base = i * 4;
            wallIndices.push(base, base + 4, base + 1, base + 1, base + 4, base + 5);
            wallIndices.push(base + 2, base + 3, base + 6, base + 3, base + 7, base + 6);
        }
    }
    const wallGeometry = new THREE.BufferGeometry();
    wallGeometry.setAttribute('position', new THREE.Float32BufferAttribute(wallPositions, 3));
    wallGeometry.setIndex(wallIndices);
    wallGeometry.computeVertexNormals();
    group.add(new THREE.Mesh(wallGeometry, new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85, side: THREE.DoubleSide })));

    const piers = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.5, 2.2, 1, 8),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.82 }), Math.ceil(points.length / 10) * 2);
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    let pierCount = 0;
    for (let i = 0; i < points.length; i += 10) {
        for (const side of [-1, 1]) {
            const position = points[i].clone().addScaledVector(rights[i], side * (halfWidth - 3.5));
            const bottom = Math.min(getCoastalTerrainHeight(position.x, position.z) - 6, -14);
            const height = position.y - 2 - bottom;
            if (height <= 1.5) continue;
            position.y = bottom + height / 2;
            matrix.compose(position, rotation, new THREE.Vector3(1, height, 1));
            piers.setMatrixAt(pierCount++, matrix);
        }
    }
    piers.count = pierCount;
    piers.castShadow = true;
    piers.receiveShadow = true;
    group.add(piers);

    const lighthouse = new THREE.Group();
    lighthouse.position.set(355, getCoastalTerrainHeight(355, -225) - 4, -225);
    const red = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
    for (let i = 0; i < 6; i++) {
        const section = new THREE.Mesh(new THREE.CylinderGeometry(8.5 - (i + 1) * 0.75, 8.5 - i * 0.75, 9, 14), i % 2 ? red : white);
        section.position.y = i * 9 + 4.5;
        section.castShadow = true;
        lighthouse.add(section);
    }
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 3.8, 5, 12), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    lantern.position.y = 56;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 6, 14), red);
    roof.position.y = 60;
    lighthouse.add(lantern, roof);
    group.add(lighthouse);

    const palmPositions = [];
    for (let i = 0; i < 180; i++) {
        const x = (Math.random() - 0.5) * 960;
        const z = (Math.random() - 0.5) * 740;
        const y = getCoastalTerrainHeight(x, z);
        if (y < 1.2 || points.some((point, index) => index % 8 === 0 && Math.hypot(x - point.x, z - point.z) < halfWidth + 18)) continue;
        palmPositions.push({ x, y, z, height: 15 + Math.random() * 6 });
    }
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.88, 1, 7),
        new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.92 }), palmPositions.length);
    const fronds = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.25, 7.5),
        new THREE.MeshStandardMaterial({ color: 0x2e8b57, roughness: 0.75 }), palmPositions.length * 6);
    palmPositions.forEach((palm, index) => {
        matrix.compose(new THREE.Vector3(palm.x, palm.y - 1.2 + palm.height / 2, palm.z),
            rotation, new THREE.Vector3(1, palm.height, 1));
        trunks.setMatrixAt(index, matrix);
        for (let i = 0; i < 6; i++) {
            const angle = i * Math.PI / 3;
            const leafRotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.38, angle, 0, 'YXZ'));
            matrix.compose(new THREE.Vector3(palm.x + Math.sin(angle) * 3.2, palm.y - 1.2 + palm.height,
                palm.z + Math.cos(angle) * 3.2), leafRotation, new THREE.Vector3(1, 1, 1));
            fronds.setMatrixAt(index * 6 + i, matrix);
        }
    });
    trunks.castShadow = true;
    group.add(trunks, fronds);

    const boats = [];
    const hullGeometry = new THREE.BoxGeometry(6, 2.2, 14);
    const hullMaterial = new THREE.MeshStandardMaterial({ color: 0xf8fafc });
    const sailGeometry = new THREE.ConeGeometry(4.5, 13, 3);
    const sailMaterial = new THREE.MeshStandardMaterial({ color: 0xfef3c7 });
    for (let i = 0; i < 8; i++) {
        const boat = new THREE.Group();
        boat.position.set(40 + (Math.random() - 0.5) * 320, 0.4, -340 - Math.random() * 140);
        boat.add(new THREE.Mesh(hullGeometry, hullMaterial));
        const sail = new THREE.Mesh(sailGeometry, sailMaterial);
        sail.position.set(0, 7.5, -1);
        sail.scale.set(0.18, 1, 1);
        boat.add(sail);
        group.add(boat);
        boats.push(boat);
    }

    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 160;
    const signCtx = signCanvas.getContext('2d');
    signCtx.fillStyle = '#0c4a6e';
    signCtx.fillRect(0, 0, 512, 160);
    signCtx.strokeStyle = '#fbbf24';
    signCtx.lineWidth = 10;
    signCtx.strokeRect(6, 6, 500, 148);
    signCtx.textAlign = 'center';
    signCtx.fillStyle = '#ffffff';
    signCtx.font = '900 48px sans-serif';
    signCtx.fillText('COSTA 40 KM', 256, 82);
    signCtx.fillStyle = '#fde047';
    signCtx.font = '700 22px sans-serif';
    signCtx.fillText('ORLA ELEVADA • MEGA RAMPA', 256, 124);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(20, 3.2),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(signCanvas), side: THREE.DoubleSide }));
    const startDirection = points[1].clone().sub(points[0]);
    startDirection.y = 0;
    startDirection.normalize();
    sign.position.copy(points[0]).add(new THREE.Vector3(0, 16.5, 0)).addScaledVector(startDirection, -1.15);
    sign.rotation.y = Math.atan2(startDirection.x, startDirection.z) + Math.PI;
    const reverseSign = sign.clone();
    reverseSign.position.addScaledVector(startDirection, 2.3);
    reverseSign.rotation.y += Math.PI;
    group.add(sign, reverseSign);

    const rampCanvas = document.createElement('canvas');
    rampCanvas.width = 256;
    rampCanvas.height = 512;
    const rampCtx = rampCanvas.getContext('2d');
    rampCtx.fillStyle = '#0f172a';
    rampCtx.fillRect(0, 0, 256, 512);
    rampCtx.lineJoin = 'round';
    for (let i = 0; i < 4; i++) {
        const y = 90 + i * 110;
        rampCtx.strokeStyle = i % 2 ? '#f97316' : '#facc15';
        rampCtx.lineWidth = 22;
        rampCtx.beginPath();
        rampCtx.moveTo(42, y + 40);
        rampCtx.lineTo(128, y - 30);
        rampCtx.lineTo(214, y + 40);
        rampCtx.stroke();
    }
    const rampPositions = [];
    const rampUvs = [];
    const rampIndices = [];
    for (let i = -6; i <= 6; i++) {
        const index = (rampIndex + i + points.length) % points.length;
        for (const side of [-1, 1]) {
            const edge = points[index].clone().addScaledVector(rights[index], side * (halfWidth - 2));
            rampPositions.push(edge.x, edge.y + 0.06, edge.z);
            rampUvs.push(side === -1 ? 0 : 1, (i + 6) / 12);
        }
        if (i < 6) {
            const base = (i + 6) * 2;
            rampIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        }
    }
    const rampGeometry = new THREE.BufferGeometry();
    rampGeometry.setAttribute('position', new THREE.Float32BufferAttribute(rampPositions, 3));
    rampGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(rampUvs, 2));
    rampGeometry.setIndex(rampIndices);
    group.add(new THREE.Mesh(rampGeometry,
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(rampCanvas), side: THREE.DoubleSide })));

    const rampStripes = [];
    for (let i = rampIndex - 6; i < rampIndex + 6; i++) {
        const index = (i + points.length) % points.length;
        const next = (index + 1) % points.length;
        for (const side of [-1, 1]) {
            const a = points[index].clone().addScaledVector(rights[index], side * (halfWidth - 1));
            const b = points[next].clone().addScaledVector(rights[next], side * (halfWidth - 1));
            const c = points[index].clone().addScaledVector(rights[index], side * (halfWidth - 2));
            const d = points[next].clone().addScaledVector(rights[next], side * (halfWidth - 2));
            for (const point of [a, b, c, b, d, c]) rampStripes.push(point.x, point.y + 0.08, point.z);
        }
    }
    const stripesGeometry = new THREE.BufferGeometry();
    stripesGeometry.setAttribute('position', new THREE.Float32BufferAttribute(rampStripes, 3));
    group.add(new THREE.Mesh(stripesGeometry, new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide })));

    return (dt, now) => {
        const seconds = now * 0.001;
        ocean.position.y = Math.sin(seconds * 0.9) * 0.45;
        boats.forEach((boat, index) => {
            boat.position.y = ocean.position.y + 0.4 + Math.sin(seconds * 1.4 + index * 1.1) * 0.3;
            boat.rotation.z = Math.sin(seconds * 1.1 + index * 1.1) * 0.045;
        });
    };
}
