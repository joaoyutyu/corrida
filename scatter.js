// Instance scattering: pedras, plantas e cristais espalhados com InstancedMesh (poucos draw calls).
const Scatter = (() => {
    const done = new WeakSet(), meshes = [];
    const DENSITY = { low: 0.35, medium: 0.45, high: 0.7 };
    let density = 0.45, amount = 1;
    const refresh = () => meshes.forEach(mesh => {
        mesh.visible = amount > 0;
        mesh.count = Math.floor(mesh.userData.total * Math.min(1, density * amount));
    });

    const rock = () => new THREE.DodecahedronGeometry(1, 0);
    const tuft = () => new THREE.ConeGeometry(0.5, 2, 5).translate(0, 0.9, 0);
    const bush = () => new THREE.IcosahedronGeometry(1, 0);
    const crystal = () => new THREE.OctahedronGeometry(1, 0).scale(0.45, 1.6, 0.45).translate(0, 1.1, 0);

    // [forma, cores, quantidade, tamanho mínimo, tamanho máximo, brilho]
    const SETS = {
        canyon: [[rock, [0x9a4f30, 0xb5653d, 0x82452e], 380, 0.5, 2.6],
                 [tuft, [0xa89a4a, 0x8a7d3b, 0xc2a85a], 700, 0.5, 1.3],
                 [bush, [0x6f7d3c, 0x8a8a45], 180, 0.6, 1.5]],
        coast: [[rock, [0x8d8378, 0x6f6a66], 220, 0.5, 2.2],
                [tuft, [0x4f9d55, 0x78b35a, 0xb5bd5e], 800, 0.5, 1.4],
                [bush, [0x2e8b57, 0x3fa34d], 260, 0.7, 1.8]],
        nightmare: [[rock, [0x2b2030, 0x3a2a3f], 350, 0.6, 2.8],
                    [tuft, [0x4a3540, 0x5b2c38], 600, 0.6, 1.8],
                    [crystal, [0xf97316, 0x84cc16], 90, 0.8, 2, 0.7]],
        nebula: [[rock, [0x2a2150, 0x3b2a6b], 260, 1, 5],
                 [crystal, [0x22d3ee, 0xd946ef], 200, 1, 3.5, 0.8]]
    };

    // lê a altura direto dos vértices do terreno (costa e pesadelo)
    function terrainSampler(group) {
        let terrain = null;
        group.traverse(object => {
            const p = object.isMesh && object.geometry.parameters;
            if (p && object.geometry.type === 'PlaneGeometry' && p.widthSegments > 50) terrain = object;
        });
        if (!terrain) return null;
        const { width, height, widthSegments: cols, heightSegments: rows } = terrain.geometry.parameters;
        const position = terrain.geometry.attributes.position;
        return (x, z) => {
            const gx = (x / width + 0.5) * cols, gz = (z / height + 0.5) * rows;
            if (gx < 0 || gz < 0 || gx >= cols || gz >= rows) return null;
            const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
            const h = (a, b) => position.getY(b * (cols + 1) + a);
            return (h(ix, iz) * (1 - fx) + h(ix + 1, iz) * fx) * (1 - fz)
                + (h(ix, iz + 1) * (1 - fx) + h(ix + 1, iz + 1) * fx) * fz;
        };
    }

    // devolve a altura do chão, ou null onde não pode nascer nada
    function ground(id, sample, x, z) {
        if (id === 'canyon') {
            const dx = x + 4, dz = z + 165, c = Math.cos(0.16), s = Math.sin(0.16);
            const inRiver = Math.abs(dx * c - dz * s) < 48 && Math.abs(-dx * s - dz * c) < 275;
            return inRiver ? null : -0.15;
        }
        if (id === 'nightmare') {
            const lava = Math.abs(x) < 38 && z > -278 && z < -52;
            if (lava || Math.hypot(x + 181, z - 14) < 40 || Math.hypot(x - 22, z - 22) < 45) return null;
        }
        const y = sample ? sample(x, z) : null;
        return y === null || (id === 'coast' && y < 1.2) ? null : y;
    }

    function apply(group, points, rights, halfWidth, id) {
        if (done.has(group)) return;
        done.add(group);
        const sample = terrainSampler(group), space = id === 'nebula';
        const dummy = new THREE.Object3D(), color = new THREE.Color();

        (SETS[id] || SETS.canyon).forEach(([shape, colors, total, min, max, glow]) => {
            const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
            if (glow) {
                material.emissive.setHex(colors[0]);
                material.emissiveIntensity = glow * 0.5;
            }
            const mesh = new THREE.InstancedMesh(shape(), material, total);
            let count = 0;
            for (let tries = 0; tries < total * 6 && count < total; tries++) {
                const i = Math.floor(Math.random() * points.length);
                const size = min + Math.random() * Math.random() * (max - min);
                const side = Math.random() < 0.5 ? -1 : 1;
                const distance = halfWidth + 5 + size * 2 + Math.random() * Math.random() * 90;
                const p = points[i].clone().addScaledVector(rights[i], side * distance);
                p.x += (Math.random() - 0.5) * 12;
                p.z += (Math.random() - 0.5) * 12;
                if (space) p.y += (Math.random() - 0.5) * 60;
                // longe de todos os trechos da pista, não só do que gerou o ponto
                const clear = halfWidth + 3 + size * 1.5;
                if (points.some(q => Math.hypot(p.x - q.x, p.z - q.z) < clear &&
                    (!space || Math.abs(p.y - q.y) < 15))) continue;
                if (!space) {
                    const y = ground(id, sample, p.x, p.z);
                    if (y === null) continue;
                    p.y = y;
                }
                dummy.position.copy(p);
                dummy.rotation.set(space ? Math.random() * 6 : (Math.random() - 0.5) * 0.3,
                    Math.random() * Math.PI * 2, space ? Math.random() * 6 : (Math.random() - 0.5) * 0.3);
                dummy.scale.set(size, size * (0.7 + Math.random() * 0.6), size);
                dummy.updateMatrix();
                mesh.setMatrixAt(count, dummy.matrix);
                mesh.setColorAt(count, color.setHex(colors[Math.floor(Math.random() * colors.length)]));
                count++;
            }
            mesh.userData.total = count;
            mesh.visible = amount > 0;
            mesh.count = Math.floor(count * Math.min(1, density * amount));
            mesh.frustumCulled = false; // as cópias se espalham muito além da geometria base
            mesh.castShadow = max > 1.5;
            mesh.receiveShadow = true;
            group.add(mesh);
            meshes.push(mesh);
        });
    }

    return {
        apply,
        setAmount(value) { if (value !== amount) { amount = value; refresh(); } },
        setQuality(quality) {
            density = DENSITY[quality] || 0.45;
            refresh();
        }
    };
})();
