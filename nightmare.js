function createNightmareRoadTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#211c28';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 6500; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const value = 28 + Math.floor(Math.random() * 22);
        ctx.fillStyle = `rgb(${value + 4},${value},${value + 8})`;
        ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = '#0d0912';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
        let x = 50 + Math.random() * 412;
        let y = Math.random() * 512;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let j = 0; j < 5; j++) {
            x += (Math.random() - 0.5) * 44;
            y += (Math.random() - 0.5) * 44;
            ctx.lineTo(x, y);
        }
        ctx.stroke();
    }
    ctx.fillStyle = '#f97316';
    ctx.fillRect(0, 0, 26, 512);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(486, 0, 26, 512);
    ctx.fillStyle = '#fb923c';
    for (let i = 0; i < 4; i++) ctx.fillRect(250, i * 128 + 20, 12, 72);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
}

function buildNightmareScenery(group, points, rights, halfWidth, trackOrientation) {
    function canvasTexture(width, height, paint) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        paint(canvas.getContext('2d'));
        return new THREE.CanvasTexture(canvas);
    }

    function groundHeight(x, z) {
        let height = 0;
        const mansionDistance = Math.hypot(x - 22, z - 22);
        if (mansionDistance < 78) height += Math.pow(1 - mansionDistance / 78, 2) * 14;
        if (z < -70 && z > -265) {
            const riverDistance = Math.abs(x - Math.sin(z * 0.015) * 18);
            if (riverDistance < 48) height -= Math.pow(1 - riverDistance / 48, 2) * 10;
        }
        const acidDistance = Math.hypot(x + 216, z - 14);
        if (acidDistance < 46) height -= Math.pow(1 - acidDistance / 46, 2) * 8;
        return height + Math.sin(x * 0.025) * Math.cos(z * 0.025) * 1.4;
    }

    function addBox(parent, width, height, depth, material, x, y, z) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
    }

    const skyTexture = canvasTexture(64, 256, ctx => {
        const gradient = ctx.createLinearGradient(0, 0, 0, 256);
        gradient.addColorStop(0, '#09030f');
        gradient.addColorStop(0.32, '#240b38');
        gradient.addColorStop(0.58, '#661229');
        gradient.addColorStop(0.76, '#310a24');
        gradient.addColorStop(1, '#0d0510');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 64, 256);
    });
    group.add(new THREE.Mesh(new THREE.SphereGeometry(1100, 28, 18),
        new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, fog: false })));

    const moonTexture = canvasTexture(256, 256, ctx => {
        const gradient = ctx.createRadialGradient(128, 128, 16, 128, 128, 128);
        gradient.addColorStop(0, '#fecaca');
        gradient.addColorStop(0.45, '#dc2626');
        gradient.addColorStop(0.85, '#7f1d1d');
        gradient.addColorStop(1, '#450a0a');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 256, 256);
        ctx.fillStyle = 'rgba(69,10,10,0.35)';
        for (let i = 0; i < 22; i++) {
            ctx.beginPath();
            ctx.arc(40 + Math.random() * 176, 40 + Math.random() * 176, 6 + Math.random() * 20, 0, Math.PI * 2);
            ctx.fill();
        }
    });
    const moon = new THREE.Mesh(new THREE.CircleGeometry(98, 48),
        new THREE.MeshBasicMaterial({ map: moonTexture, fog: false }));
    moon.position.set(-220, 225, -560);
    moon.lookAt(0, 30, 0);
    group.add(moon);

    const starPositions = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(Math.random() * 0.85);
        const radius = 780 + Math.random() * 180;
        starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
        starPositions[i * 3 + 1] = radius * Math.cos(phi);
        starPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    group.add(new THREE.Points(starGeometry, new THREE.PointsMaterial({
        color: 0xfde68a, size: 2, transparent: true, opacity: 0.75, fog: false
    })));

    const rimLight = new THREE.DirectionalLight(0xa855f7, 0.72);
    rimLight.position.set(220, 90, 200);
    group.add(rimLight);
    const lavaLight = new THREE.PointLight(0xef4444, 2.2, 220);
    lavaLight.position.set(0, 14, -165);
    group.add(lavaLight);
    const acidLight = new THREE.PointLight(0x84cc16, 2.4, 150);
    acidLight.position.set(-216, 16, 14);
    group.add(acidLight);

    const groundTexture = canvasTexture(512, 512, ctx => {
        ctx.fillStyle = '#1f1724';
        ctx.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 8000; i++) {
            const value = 22 + Math.floor(Math.random() * 24);
            ctx.fillStyle = `rgb(${value + 8},${value},${value + 12})`;
            ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
        }
        ctx.strokeStyle = 'rgba(234,88,12,0.28)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 18; i++) {
            let x = Math.random() * 512;
            let y = Math.random() * 512;
            ctx.beginPath();
            ctx.moveTo(x, y);
            for (let j = 0; j < 5; j++) {
                x += (Math.random() - 0.5) * 60;
                y += (Math.random() - 0.5) * 60;
                ctx.lineTo(x, y);
            }
            ctx.stroke();
        }
    });
    groundTexture.wrapS = groundTexture.wrapT = THREE.RepeatWrapping;
    groundTexture.repeat.set(14, 14);
    const terrainGeometry = new THREE.PlaneGeometry(820, 820, 96, 96);
    terrainGeometry.rotateX(-Math.PI / 2);
    const terrainPositions = terrainGeometry.attributes.position;
    for (let i = 0; i < terrainPositions.count; i++) {
        terrainPositions.setY(i, groundHeight(terrainPositions.getX(i), terrainPositions.getZ(i)));
    }
    terrainGeometry.computeVertexNormals();
    const terrain = new THREE.Mesh(terrainGeometry,
        new THREE.MeshStandardMaterial({ map: groundTexture, roughness: 0.92, metalness: 0.08 }));
    terrain.receiveShadow = true;
    group.add(terrain);

    const lavaMaterial = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
    const lava = new THREE.Mesh(new THREE.PlaneGeometry(68, 220), lavaMaterial);
    lava.rotation.x = -Math.PI / 2;
    lava.position.set(0, -3.8, -165);
    group.add(lava);
    const stoneMaterial = new THREE.MeshStandardMaterial({ color: 0x2c2233, roughness: 0.92 });
    const acidRim = new THREE.Mesh(new THREE.TorusGeometry(35, 3.2, 10, 32), stoneMaterial);
    acidRim.rotation.x = Math.PI / 2;
    acidRim.position.set(-216, groundHeight(-181, 14) + 0.2, 14);
    group.add(acidRim);
    const acid = new THREE.Mesh(new THREE.CircleGeometry(34, 32), new THREE.MeshBasicMaterial({ color: 0x84cc16 }));
    acid.rotation.x = -Math.PI / 2;
    acid.position.set(-216, -3.2, 14);
    group.add(acid);
    const bubbleGeometry = new THREE.SphereGeometry(1, 10, 10);
    const bubbleMaterial = new THREE.MeshBasicMaterial({ color: 0xd9f99d, transparent: true, opacity: 0.85 });
    const bubbles = [];
    for (let i = 0; i < 14; i++) {
        const bubble = new THREE.Mesh(bubbleGeometry, bubbleMaterial);
        const angle = Math.random() * Math.PI * 2;
        const radius = Math.random() * 24;
        bubble.position.set(-216 + Math.cos(angle) * radius, -3, 14 + Math.sin(angle) * radius);
        const size = 1.1 + Math.random() * 1.8;
        bubble.scale.setScalar(size);
        group.add(bubble);
        bubbles.push({ bubble, size, phase: Math.random() * Math.PI * 2 });
    }

    const sidePositions = [];
    const sideIndices = [];
    for (let i = 0; i <= points.length; i++) {
        const index = i % points.length;
        const left = points[index].clone().addScaledVector(rights[index], -halfWidth);
        const right = points[index].clone().addScaledVector(rights[index], halfWidth);
        sidePositions.push(left.x, left.y, left.z, left.x, left.y - 2.6, left.z);
        sidePositions.push(right.x, right.y, right.z, right.x, right.y - 2.6, right.z);
        if (i < points.length) {
            const base = i * 4;
            sideIndices.push(base, base + 4, base + 1, base + 1, base + 4, base + 5);
            sideIndices.push(base + 2, base + 3, base + 6, base + 3, base + 7, base + 6);
        }
    }
    const sideGeometry = new THREE.BufferGeometry();
    sideGeometry.setAttribute('position', new THREE.Float32BufferAttribute(sidePositions, 3));
    sideGeometry.setIndex(sideIndices);
    sideGeometry.computeVertexNormals();
    group.add(new THREE.Mesh(sideGeometry, stoneMaterial));

    const woodTexture = canvasTexture(256, 512, ctx => {
        ctx.fillStyle = '#3d2216';
        ctx.fillRect(0, 0, 256, 512);
        for (let y = 0; y < 512; y += 32) {
            ctx.fillStyle = (y / 32) % 2 === 0 ? '#4f2c1c' : '#351c11';
            ctx.fillRect(0, y + 2, 256, 28);
            ctx.fillStyle = '#140905';
            ctx.fillRect(0, y, 256, 3);
            ctx.fillStyle = '#52525b';
            ctx.fillRect(16, y + 12, 5, 5);
            ctx.fillRect(235, y + 12, 5, 5);
        }
        ctx.fillStyle = '#27272a';
        ctx.fillRect(0, 0, 18, 512);
        ctx.fillRect(238, 0, 18, 512);
    });
    woodTexture.wrapS = woodTexture.wrapT = THREE.RepeatWrapping;
    const bridgePositions = [];
    const bridgeUvs = [];
    const bridgeIndices = [];
    for (let i = 166; i <= 224; i++) {
        const left = points[i].clone().addScaledVector(rights[i], -halfWidth + 0.15);
        const right = points[i].clone().addScaledVector(rights[i], halfWidth - 0.15);
        bridgePositions.push(left.x, left.y + 0.06, left.z, right.x, right.y + 0.06, right.z);
        bridgeUvs.push(0, (i - 166) * 0.45, 1, (i - 166) * 0.45);
        if (i < 224) {
            const base = (i - 166) * 2;
            bridgeIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        }
    }
    const bridgeGeometry = new THREE.BufferGeometry();
    bridgeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(bridgePositions, 3));
    bridgeGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(bridgeUvs, 2));
    bridgeGeometry.setIndex(bridgeIndices);
    bridgeGeometry.computeVertexNormals();
    const bridgeDeck = new THREE.Mesh(bridgeGeometry,
        new THREE.MeshStandardMaterial({ map: woodTexture, roughness: 0.88, metalness: 0.1 }));
    bridgeDeck.receiveShadow = true;
    group.add(bridgeDeck);

    const railMaterial = new THREE.MeshStandardMaterial({ color: 0x3b2d42, roughness: 0.65, metalness: 0.5 });
    const lanternMaterial = new THREE.MeshBasicMaterial({ color: 0xfb923c });
    const railCount = Math.ceil(points.length / 4) * 2;
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 2.8, 0.45), stoneMaterial, railCount);
    const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.35, 14), railMaterial, railCount);
    const matrix = new THREE.Matrix4();
    const scale = new THREE.Vector3(1, 1, 1);
    let railIndex = 0;
    for (let i = 0; i < points.length; i += 4) {
        const orientation = trackOrientation(i);
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(orientation);
        for (const side of [-1, 1]) {
            const edge = points[i].clone().addScaledVector(rights[i], side * (halfWidth + 0.35));
            matrix.compose(edge.clone().addScaledVector(up, 1.4), orientation, scale);
            posts.setMatrixAt(railIndex, matrix);
            matrix.compose(edge.clone().addScaledVector(up, 1.6), orientation, scale);
            rails.setMatrixAt(railIndex, matrix);
            if (i % 16 === 0) {
                const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.65), lanternMaterial);
                lamp.position.copy(edge).addScaledVector(up, 2.8);
                lamp.quaternion.copy(orientation);
                group.add(lamp);
            }
            railIndex++;
        }
    }
    group.add(posts, rails);

    for (let i = 0; i < points.length; i += 14) {
        const point = points[i];
        const bottom = Math.min(groundHeight(point.x, point.z) - 4, -8);
        const height = point.y - 2 - bottom;
        if (height <= 1.5) continue;
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(2, 3, height, 8), stoneMaterial);
        pillar.position.set(point.x, bottom + height / 2, point.z);
        pillar.receiveShadow = true;
        group.add(pillar);
    }

    const towerTops = [[], []];
    for (const index of [170, 220]) {
        const point = points[index];
        const orientation = trackOrientation(index);
        for (const [sideIndex, side] of [-1, 1].entries()) {
            const edge = point.clone().addScaledVector(rights[index], side * (halfWidth + 1.4));
            const bottom = groundHeight(edge.x, edge.z) - 5;
            const top = point.y + 28;
            const tower = new THREE.Mesh(new THREE.BoxGeometry(3.2, top - bottom, 3.2), stoneMaterial);
            tower.position.set(edge.x, (bottom + top) / 2, edge.z);
            tower.rotation.y = Math.atan2(points[(index + 1) % points.length].x - point.x, points[(index + 1) % points.length].z - point.z);
            tower.castShadow = true;
            group.add(tower);
            const cap = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5.2, 4), stoneMaterial);
            cap.position.set(edge.x, top + 2.6, edge.z);
            group.add(cap);
            towerTops[sideIndex].push(new THREE.Vector3(edge.x, top - 1, edge.z));
        }
        const crossbeam = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2 + 5.6, 2.2, 2.4), stoneMaterial);
        crossbeam.position.copy(point);
        crossbeam.quaternion.copy(orientation);
        crossbeam.translateY(26);
        group.add(crossbeam);
    }
    const cableMaterial = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.7, roughness: 0.4 });
    for (const [sideIndex, side] of [-1, 1].entries()) {
        const [start, end] = towerTops[sideIndex];
        const middle = start.clone().lerp(end, 0.5);
        middle.y -= 14;
        const curve = new THREE.CatmullRomCurve3([start, middle, end]);
        group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.35, 6, false), cableMaterial));
        for (let k = 1; k < 10; k++) {
            const t = k / 10;
            const top = curve.getPointAt(t);
            const index = Math.round(170 + t * 50);
            const deck = points[index].clone().addScaledVector(rights[index], side * (halfWidth + 0.4));
            const height = top.y - deck.y;
            if (height <= 0.5) continue;
            const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, height, 5), cableMaterial);
            hanger.position.set(deck.x, deck.y + height / 2, deck.z);
            group.add(hanger);
        }
    }

    const jumpTexture = canvasTexture(256, 512, ctx => {
        ctx.fillStyle = '#1a0e22';
        ctx.fillRect(0, 0, 256, 512);
        ctx.lineWidth = 22;
        ctx.lineJoin = 'round';
        for (let i = 0; i < 4; i++) {
            const y = 55 + i * 110;
            ctx.strokeStyle = i % 2 === 0 ? '#84cc16' : '#f97316';
            ctx.beginPath();
            ctx.moveTo(42, y + 55);
            ctx.lineTo(128, y);
            ctx.lineTo(214, y + 55);
            ctx.stroke();
        }
    });
    const jumpMarker = new THREE.Mesh(new THREE.PlaneGeometry(8, 6),
        new THREE.MeshBasicMaterial({ map: jumpTexture, side: THREE.DoubleSide }));
    jumpMarker.position.copy(points[304]);
    jumpMarker.position.y += 0.15;
    jumpMarker.quaternion.copy(trackOrientation(304));
    jumpMarker.rotateX(-Math.PI / 2);
    group.add(jumpMarker);
    const boneMaterial = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.65 });
    for (let index = 300; index <= 308; index += 2) {
        const ribs = new THREE.Group();
        ribs.position.copy(points[index]);
        ribs.quaternion.copy(trackOrientation(index));
        for (const side of [-1, 1]) {
            const curve = new THREE.QuadraticBezierCurve3(
                new THREE.Vector3(side * (halfWidth + 0.2), 0.2, 0),
                new THREE.Vector3(side * (halfWidth + 3.5), 1.6, 0),
                new THREE.Vector3(side * (halfWidth + 2.5), 5, 0)
            );
            ribs.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.48, 6, false), boneMaterial));
        }
        group.add(ribs);
    }

    const mansion = new THREE.Group();
    mansion.position.set(22, groundHeight(22, 22) - 3, 22);
    const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x24172b, roughness: 0.92 });
    const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x140b1a, roughness: 0.88 });
    const windowMaterial = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    addBox(mansion, 36, 36, 26, wallMaterial, 0, 18, 0);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(28, 22, 4), roofMaterial);
    roof.position.y = 46;
    roof.rotation.y = Math.PI / 4;
    mansion.add(roof);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(5, 8, 52, 6), wallMaterial);
    spire.position.set(-18, 26, 8);
    spire.rotation.z = -0.05;
    mansion.add(spire);
    const spireCap = new THREE.Mesh(new THREE.ConeGeometry(9.5, 18, 6), roofMaterial);
    spireCap.position.set(-19.5, 60, 8);
    spireCap.rotation.z = -0.05;
    mansion.add(spireCap);
    for (const [x, y, z] of [[-8, 20, 13.2], [8, 20, 13.2], [-8, 30, 13.2], [8, 30, 13.2]]) {
        const window = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 6), windowMaterial);
        window.position.set(x, y, z);
        mansion.add(window);
    }
    group.add(mansion);

    const treeMaterial = new THREE.MeshStandardMaterial({ color: 0x1e1321, roughness: 0.96 });
    const trunkGeometry = new THREE.CylinderGeometry(0.65, 2.3, 20, 6);
    const branchGeometry = new THREE.CylinderGeometry(0.22, 0.7, 10, 5);
    function nearTrack(x, z, distance) {
        return points.some(point => Math.hypot(x - point.x, z - point.z) < distance);
    }
    for (let i = 0; i < 48; i++) {
        const x = (Math.random() - 0.5) * 580;
        const z = (Math.random() - 0.5) * 480;
        const y = groundHeight(x, z);
        if (y < -1.5 || Math.hypot(x - 22, z - 22) < 36 || nearTrack(x, z, halfWidth + 15)) continue;
        const tree = new THREE.Group();
        const trunk = new THREE.Mesh(trunkGeometry, treeMaterial);
        trunk.position.y = 8;
        tree.add(trunk);
        for (const side of [-1, 1]) {
            const branch = new THREE.Mesh(branchGeometry, treeMaterial);
            branch.position.set(side * 2.7, side > 0 ? 14 : 12.5, side > 0 ? 0 : 1.2);
            branch.rotation.z = side * -0.8;
            tree.add(branch);
        }
        tree.position.set(x, y, z);
        tree.scale.setScalar(0.8 + Math.random() * 0.95);
        group.add(tree);
    }

    const graveGeometry = new THREE.BoxGeometry(2.6, 4.8, 0.9);
    const graveMaterial = new THREE.MeshStandardMaterial({ color: 0x4b4453, roughness: 0.9 });
    for (let i = 0; i < 28; i++) {
        const x = 22 + (Math.random() - 0.5) * 140;
        const z = 22 + (Math.random() - 0.5) * 120;
        const y = groundHeight(x, z);
        if (y < -1 || nearTrack(x, z, halfWidth + 8)) continue;
        const grave = new THREE.Mesh(graveGeometry, graveMaterial);
        grave.position.set(x, y + 1.4, z);
        grave.rotation.set(0, Math.random() * Math.PI, (Math.random() - 0.5) * 0.16);
        group.add(grave);
    }
    const pumpkinGeometry = new THREE.SphereGeometry(1.25, 10, 8);
    const pumpkinMaterial = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xc2410c, emissiveIntensity: 0.45 });
    const pedestalGeometry = new THREE.CylinderGeometry(1.1, 1.35, 1.6, 6);
    for (let i = 0; i < 24; i++) {
        const index = Math.floor(i / 24 * points.length);
        const side = i % 2 === 0 ? 1 : -1;
        const edge = points[index].clone().addScaledVector(rights[index], side * (halfWidth + 2.2));
        const pedestal = new THREE.Mesh(pedestalGeometry, stoneMaterial);
        pedestal.position.copy(edge);
        pedestal.position.y -= 0.2;
        const pumpkin = new THREE.Mesh(pumpkinGeometry, pumpkinMaterial);
        pumpkin.scale.set(1.15, 0.88, 1.15);
        pumpkin.position.copy(edge);
        pumpkin.position.y += 1.3;
        group.add(pedestal, pumpkin);
    }

    return function updateNightmare(dt, now) {
        const time = now * 0.001;
        lavaMaterial.color.setHex(0xdc2626).multiplyScalar(0.9 + 0.1 * Math.sin(time * 2));
        bubbles.forEach(({ bubble, size, phase }) => {
            bubble.scale.setScalar(size * (0.8 + 0.2 * Math.sin(time * 2 + phase)));
        });
    };
}
