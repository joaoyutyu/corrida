// Light baking: a luz das lâmpadas sobre a pista é calculada uma vez, ao carregar, e guardada nos vértices.
const Bake = (() => {
    const done = new WeakSet();
    const material = new THREE.MeshBasicMaterial({
        vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3
    });
    const REACH = 34, COLS = 6;

    return {
        apply(group, points, rights, halfWidth, lamps, id) {
            if (done.has(group)) return;
            done.add(group);
            const power = id === 'nebula' || id === 'nightmare' ? 0.55 : 0.18;
            const positions = [], colors = [], index = [], color = new THREE.Color(), p = new THREE.Vector3();
            for (let i = 0; i <= points.length; i++) {
                const n = i % points.length;
                for (let j = 0; j <= COLS; j++) {
                    p.copy(points[n]).addScaledVector(rights[n], (j / COLS * 2 - 1) * halfWidth);
                    positions.push(p.x, p.y + 0.05, p.z);
                    color.setRGB(0, 0, 0);
                    lamps.forEach(lamp => {
                        const near = 1 - lamp.position.distanceTo(p) / REACH;
                        if (near <= 0) return;
                        const f = near * near * power;
                        color.r += lamp.color.r * f;
                        color.g += lamp.color.g * f;
                        color.b += lamp.color.b * f;
                    });
                    colors.push(color.r, color.g, color.b);
                    if (i < points.length && j < COLS) {
                        const a = i * (COLS + 1) + j, b = a + COLS + 1;
                        index.push(a, a + 1, b, a + 1, b + 1, b);
                    }
                }
            }
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
            geometry.setIndex(index);
            group.add(new THREE.Mesh(geometry, material));
        },
        update() {
            material.visible = FX.on('bake');
            material.color.setScalar(FX.value('bake'));
        }
    };
})();
