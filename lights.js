// Practical lights: as luminárias visíveis do cenário (e os faróis) iluminam de verdade.
// Um conjunto fixo de luzes é reaproveitado nas lâmpadas mais próximas, para manter o FPS.
const Lamps = (() => {
    const COLORS = [0xfff0b0, 0xffe6a3, 0xfef08a, 0xf97316, 0xfb923c, 0xf59e0b, 0x00f3ff, 0xd946ef];
    const POWER = { coast: 0.6, nebula: 1.8, nightmare: 2.2 }; // pistas de dia ficam mais discretas
    const COUNT = 6, RANGE = 42;
    const pool = [], lamps = [];
    const eye = new THREE.Vector3(), matrix = new THREE.Matrix4();
    let headlight = null, power = 0.7;

    function create(scene) {
        for (let i = 0; i < COUNT; i++) {
            const light = new THREE.PointLight(0xffffff, 0, RANGE, 1.5);
            pool.push(light);
            scene.add(light);
        }
        headlight = new THREE.SpotLight(0xfff1c4, 0, 70, 0.5, 0.6, 1.2);
        scene.add(headlight, headlight.target);
    }

    function add(position, color) {
        // lâmpadas coladas contam como uma só
        if (!lamps.some(lamp => lamp.position.distanceToSquared(position) < 36)) lamps.push({ position, color, distance: 0 });
    }

    function scan(object) {
        const material = object.material;
        if (!object.isMesh || !material.isMeshBasicMaterial || material.map || material.transparent) return;
        if (!COLORS.includes(material.color.getHex()) || object.geometry.type === 'CircleGeometry') return;
        if (object.isInstancedMesh) {
            for (let i = 0; i < object.count; i++) {
                object.getMatrixAt(i, matrix);
                add(new THREE.Vector3().setFromMatrixPosition(matrix).applyMatrix4(object.matrixWorld), material.color);
            }
        } else add(object.getWorldPosition(new THREE.Vector3()), material.color);
    }

    return {
        setup(scene, trackGroup, id) {
            if (!headlight) create(scene);
            lamps.length = 0;
            power = POWER[id] || 0.7;
            trackGroup.updateMatrixWorld(true);
            trackGroup.traverse(scan);
        },
        update(camera, car, quality) {
            if (!headlight) return;
            const on = quality !== 'low';
            camera.getWorldPosition(eye);
            lamps.forEach(lamp => lamp.distance = lamp.position.distanceTo(eye));
            lamps.sort((a, b) => a.distance - b.distance);
            // a luz vai sumindo antes de trocar de lâmpada, sem "piscar"
            const limit = lamps[COUNT] ? lamps[COUNT].distance : Infinity;
            pool.forEach((light, i) => {
                const lamp = lamps[i];
                light.intensity = 0;
                if (!on || !lamp) return;
                light.position.copy(lamp.position);
                light.position.y -= 0.6;
                light.color.copy(lamp.color);
                light.intensity = power * FX.value('lights') * Math.min(1, (limit - lamp.distance) / 20);
            });
            headlight.intensity = on && car ? power * 1.2 * FX.value('lights') : 0;
            if (car) {
                car.updateMatrixWorld();
                headlight.position.set(0, 1.6, 2.6).applyMatrix4(car.matrixWorld);
                headlight.target.position.set(0, 0, 22).applyMatrix4(car.matrixWorld);
            }
        }
    };
})();
