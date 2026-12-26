function buildCanyonScenery(scene, points, tangents, normals, rights, ramps, halfWidth, trackOrientation) {
    const count = points.length;
    const orange = new THREE.MeshToonMaterial({ color: 0xf97316 });
    const dark = new THREE.MeshToonMaterial({ color: 0x27272a });
    const rockMaterials = [0x9a4f30, 0xb5653d, 0xc87b4a, 0x82452e].map(color => new THREE.MeshToonMaterial({ color }));
    const cactusMaterial = new THREE.MeshToonMaterial({ color: 0x3f8352 });

    function box(parent, width, height, depth, material, x, y, z) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
    }

    function labelTexture(text, background, foreground) {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 6;
        ctx.strokeRect(5, 5, 502, 118);
        ctx.fillStyle = foreground;
        ctx.font = 'bold 48px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, 256, 64, 465);
        return new THREE.CanvasTexture(canvas);
    }

    function flatPlane(width, length, color, x, y, z) {
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), new THREE.MeshToonMaterial({ color }));
        mesh.rotation.x = -Math.PI / 2;
        mesh.rotation.z = 0.16;
        mesh.position.set(x, y, z);
        mesh.receiveShadow = true;
        scene.add(mesh);
    }
    flatPlane(86, 540, 0x7c4427, -4, 0.12, -165);
    flatPlane(38, 530, 0x06b6d4, -4, 0.25, -165);
    const foamMaterial = new THREE.MeshBasicMaterial({ color: 0xccf4ff, transparent: true, opacity: 0.65 });
    for (let i = 0; i < 18; i++) {
        const foam = new THREE.Mesh(new THREE.PlaneGeometry(3 + Math.random() * 5, 16 + Math.random() * 14), foamMaterial);
        foam.rotation.x = -Math.PI / 2;
        foam.rotation.z = 0.16;
        foam.position.set(-4 + (Math.random() - 0.5) * 20, 0.32, -380 + i * 24);
        scene.add(foam);
    }

    const sidePositions = [];
    const sideIndices = [];
    for (let i = 0; i <= count; i++) {
        const index = i % count;
        const left = points[index].clone().addScaledVector(rights[index], -halfWidth);
        const right = points[index].clone().addScaledVector(rights[index], halfWidth);
        sidePositions.push(left.x, left.y, left.z, left.x, left.y - 3.2, left.z);
        sidePositions.push(right.x, right.y, right.z, right.x, right.y - 3.2, right.z);
        if (i < count) {
            const base = i * 4;
            sideIndices.push(base, base + 4, base + 1, base + 1, base + 4, base + 5);
            sideIndices.push(base + 2, base + 3, base + 6, base + 3, base + 7, base + 6);
        }
    }
    const sides = new THREE.BufferGeometry();
    sides.setAttribute('position', new THREE.Float32BufferAttribute(sidePositions, 3));
    sides.setIndex(sideIndices);
    sides.computeVertexNormals();
    scene.add(new THREE.Mesh(sides, dark));

    const railCount = Math.ceil(count / 2) * 2;
    const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.4, 7.5), orange, railCount);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 1.5, 0.5), orange, railCount);
    const matrix = new THREE.Matrix4();
    const scale = new THREE.Vector3(1, 1, 1);
    let railIndex = 0;
    for (let i = 0; i < count; i += 2) {
        for (const side of [-1, 1]) {
            const p = points[i].clone().addScaledVector(rights[i], side * (halfWidth + 0.45));
            const q = trackOrientation(i);
            const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
            matrix.compose(p.clone().addScaledVector(up, 1.5), q, scale);
            rails.setMatrixAt(railIndex, matrix);
            matrix.compose(p.clone().addScaledVector(up, 0.75), q, scale);
            posts.setMatrixAt(railIndex, matrix);
            railIndex++;
        }
    }
    scene.add(rails, posts);

    const supportMaterial = new THREE.MeshToonMaterial({ color: 0x986a4c });
    for (let i = 7; i < count; i += 14) {
        if (i >= 186 && i <= 236) continue;
        const p = points[i];
        const height = p.y - 2;
        if (height <= 2) continue;
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.4, height, 7), supportMaterial);
        pillar.position.set(p.x, height / 2, p.z);
        pillar.receiveShadow = true;
        scene.add(pillar);
    }

    const bridgeMaterial = new THREE.MeshToonMaterial({ color: 0xf97316 });
    const cableMaterial = new THREE.LineBasicMaterial({ color: 0x78350f });
    const bridgeStart = 186;
    const bridgeEnd = 236;
    for (const index of [bridgeStart, bridgeEnd]) {
        const frame = new THREE.Group();
        frame.position.copy(points[index]);
        frame.quaternion.copy(trackOrientation(index));
        box(frame, 2.4, 28, 2.8, bridgeMaterial, -halfWidth - 2, 14, 0);
        box(frame, 2.4, 28, 2.8, bridgeMaterial, halfWidth + 2, 14, 0);
        box(frame, halfWidth * 2 + 6, 2.5, 3, bridgeMaterial, 0, 27, 0);
        scene.add(frame);
    }
    for (const side of [-1, 1]) {
        const cablePoints = [];
        for (let i = bridgeStart; i <= bridgeEnd; i++) {
            const t = (i - bridgeStart) / (bridgeEnd - bridgeStart);
            const p = points[i].clone().addScaledVector(rights[i], side * (halfWidth + 2));
            p.y += 14 + 13 * Math.pow(2 * t - 1, 2);
            cablePoints.push(p);
            if ((i - bridgeStart) % 4 === 0) {
                const bottom = points[i].clone().addScaledVector(rights[i], side * (halfWidth + 2));
                bottom.y += 1.5;
                scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([bottom, p]), cableMaterial));
            }
        }
        scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(cablePoints), cableMaterial));
    }

    function tunnel(start, end, label) {
        const roofMaterial = new THREE.MeshToonMaterial({ color: 0x85482f, side: THREE.DoubleSide });
        const lightMaterial = new THREE.MeshBasicMaterial({ color: 0xffe6a3 });
        const archGeometry = new THREE.TorusGeometry(halfWidth + 2.4, 1.25, 6, 16, Math.PI);
        const rockGeometry = new THREE.DodecahedronGeometry(9, 0);
        const roofPositions = [];
        const roofIndices = [];
        const archSteps = 16;
        for (let i = start; i <= end; i++) {
            const orientation = trackOrientation(i);
            for (let j = 0; j <= archSteps; j++) {
                const angle = j * Math.PI / archSteps;
                const point = new THREE.Vector3(Math.cos(angle) * (halfWidth + 2.4), 2 + Math.sin(angle) * (halfWidth + 2.4), 0);
                point.applyQuaternion(orientation).add(points[i]);
                roofPositions.push(point.x, point.y, point.z);
                if (i < end && j < archSteps) {
                    const base = (i - start) * (archSteps + 1) + j;
                    roofIndices.push(base, base + 1, base + archSteps + 1, base + 1, base + archSteps + 2, base + archSteps + 1);
                }
            }
        }
        const roof = new THREE.BufferGeometry();
        roof.setAttribute('position', new THREE.Float32BufferAttribute(roofPositions, 3));
        roof.setIndex(roofIndices);
        roof.computeVertexNormals();
        scene.add(new THREE.Mesh(roof, roofMaterial));
        for (let i = start; i <= end; i += 3) {
            const group = new THREE.Group();
            group.position.copy(points[i]);
            group.quaternion.copy(trackOrientation(i));
            const arch = new THREE.Mesh(archGeometry, roofMaterial);
            arch.position.y = 2;
            group.add(arch);
            for (const side of [-1, 1]) {
                const rock = new THREE.Mesh(rockGeometry, rockMaterials[(i + (side + 1)) % rockMaterials.length]);
                rock.position.set(side * (halfWidth + 9.5), 4, 0);
                rock.scale.set(1, 1.25, 0.8);
                group.add(rock);
            }
            if ((i - start) % 6 === 0) box(group, 3.2, 0.25, 0.6, lightMaterial, 0, 12.5, 0);
            scene.add(group);
        }
        const portal = new THREE.Group();
        portal.position.copy(points[start]);
        portal.quaternion.copy(trackOrientation(start));
        box(portal, 2, 13, 2.5, orange, -halfWidth - 1.5, 6.5, 0);
        box(portal, 2, 13, 2.5, orange, halfWidth + 1.5, 6.5, 0);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(15, 3), new THREE.MeshBasicMaterial({
            map: labelTexture(label, '#18181b', '#ffffff'), side: THREE.DoubleSide
        }));
        sign.position.set(0, 13, -1.4);
        sign.rotation.y = Math.PI;
        portal.add(sign);
        scene.add(portal);
    }
    tunnel(124, 158, 'TÚNEL NORTE');
    tunnel(338, 372, 'TÚNEL SUL');

    const arrowCanvas = document.createElement('canvas');
    arrowCanvas.width = 256;
    arrowCanvas.height = 512;
    const arrowCtx = arrowCanvas.getContext('2d');
    arrowCtx.fillStyle = '#242124';
    arrowCtx.fillRect(0, 0, 256, 512);
    arrowCtx.lineWidth = 24;
    arrowCtx.lineJoin = 'round';
    for (let i = 0; i < 4; i++) {
        const y = 55 + i * 110;
        arrowCtx.strokeStyle = i % 2 ? '#f97316' : '#fde047';
        arrowCtx.beginPath();
        arrowCtx.moveTo(40, y + 55);
        arrowCtx.lineTo(128, y);
        arrowCtx.lineTo(216, y + 55);
        arrowCtx.stroke();
    }
    const arrowMaterial = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(arrowCanvas), side: THREE.DoubleSide });
    ramps.forEach(ramp => {
        const marker = new THREE.Mesh(new THREE.PlaneGeometry(8, 6), arrowMaterial);
        marker.quaternion.copy(trackOrientation(ramp.index));
        marker.rotateX(-Math.PI / 2);
        marker.position.copy(points[ramp.index]);
        marker.position.y += 0.15;
        scene.add(marker);
        const sign = new THREE.Group();
        sign.position.copy(points[ramp.index]);
        sign.quaternion.copy(trackOrientation(ramp.index));
        const board = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.4), new THREE.MeshBasicMaterial({
            map: labelTexture(ramp.label, '#f97316', '#18181b'), side: THREE.DoubleSide
        }));
        board.position.set(-halfWidth - 6, 4.5, 0);
        board.rotation.y = Math.PI;
        sign.add(board);
        box(sign, 0.4, 3.5, 0.4, dark, -halfWidth - 6, 1.75, 0);
        scene.add(sign);
    });

    const mesaGeometry = new THREE.CylinderGeometry(1, 1.28, 1, 7);
    const mesas = [
        [-350, 45, -250, 65, 90], [345, 43, -270, 70, 86], [-380, 40, 100, 75, 80],
        [375, 38, 80, 68, 76], [-315, 33, 330, 60, 66], [320, 35, 330, 64, 70],
        [-165, 25, -340, 48, 50], [165, 25, -340, 48, 50], [20, 17, 15, 30, 34]
    ];
    mesas.forEach(([x, y, z, radius, height], index) => {
        const mesa = new THREE.Mesh(mesaGeometry, rockMaterials[index % rockMaterials.length]);
        mesa.position.set(x, y, z);
        mesa.scale.set(radius, height, radius);
        mesa.rotation.y = index * 0.7;
        mesa.receiveShadow = true;
        scene.add(mesa);
    });

    const cactusTrunk = new THREE.CylinderGeometry(0.7, 0.9, 7, 7);
    const cactusArm = new THREE.CylinderGeometry(0.35, 0.45, 3.2, 6);
    for (let i = 0; i < count; i += 8) {
        for (const side of [-1, 1]) {
            const position = points[i].clone().addScaledVector(normals[i], side * (halfWidth + 20 + Math.random() * 30));
            if (points.some(p => Math.hypot(p.x - position.x, p.z - position.z) < halfWidth + 10)) continue;
            const cactus = new THREE.Group();
            const trunk = new THREE.Mesh(cactusTrunk, cactusMaterial);
            trunk.position.y = 3.5;
            const arm = new THREE.Mesh(cactusArm, cactusMaterial);
            arm.position.set(1.2, 4, 0);
            arm.rotation.z = -0.75;
            cactus.add(trunk, arm);
            cactus.position.set(position.x, 0, position.z);
            cactus.rotation.y = Math.random() * Math.PI * 2;
            cactus.scale.setScalar(0.75 + Math.random() * 0.7);
            scene.add(cactus);
        }
    }

    const stand = new THREE.Group();
    const standPosition = points[0].clone().addScaledVector(normals[0], halfWidth + 15);
    stand.position.set(standPosition.x, 0, standPosition.z);
    stand.rotation.y = Math.atan2(tangents[0].x, tangents[0].z);
    box(stand, 10, 7, 36, dark, 0, 3.5, 0);
    box(stand, 12, 0.8, 38, orange, 0, 9.5, 0);
    scene.add(stand);

    const poleMaterial = new THREE.MeshToonMaterial({ color: 0x374151 });
    const lampMaterial = new THREE.MeshBasicMaterial({ color: 0xfff0b0 });
    for (let i = 12; i < count; i += 24) {
        const position = points[i].clone().addScaledVector(rights[i], (i % 48 ? 1 : -1) * (halfWidth + 4));
        const pole = new THREE.Group();
        pole.position.copy(position);
        box(pole, 0.45, 11, 0.45, poleMaterial, 0, 5.5, 0);
        box(pole, 3, 0.5, 1, lampMaterial, 0, 11, 0);
        scene.add(pole);
    }
}
