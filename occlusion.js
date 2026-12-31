// Occlusion culling pela GPU (WebGL2): testa se a caixa de cada bloco de objetos aparece na tela.
// O resultado chega alguns quadros depois e esconde os blocos totalmente encobertos.
const Occlusion = (() => {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
    const scene = new THREE.Scene(), eye = new THREE.Vector3();
    const proxies = new Map();
    let gl = null;

    function proxy(cell) {
        const mesh = new THREE.Mesh(box, material);
        cell.box.getCenter(mesh.position);
        cell.box.getSize(mesh.scale);
        const state = { mesh, query: null, waiting: false, running: false };
        mesh.onBeforeRender = () => {
            if (state.waiting) return;
            state.query = state.query || gl.createQuery();
            gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, state.query);
            state.running = true;
        };
        mesh.onAfterRender = () => {
            if (!state.running) return;
            gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
            state.running = false;
            state.waiting = true;
        };
        scene.add(mesh);
        proxies.set(cell, state);
        return state;
    }

    return {
        test(renderer, camera) {
            if (!renderer.capabilities.isWebGL2 || !FX.on('occlusion')) return;
            gl = renderer.getContext();
            camera.getWorldPosition(eye);
            Scatter.cells.forEach(cell => {
                const state = proxies.get(cell) || proxy(cell);
                if (state.waiting && gl.getQueryParameter(state.query, gl.QUERY_RESULT_AVAILABLE)) {
                    cell.occluded = !gl.getQueryParameter(state.query, gl.QUERY_RESULT);
                    state.waiting = false;
                }
                const near = cell.box.distanceToPoint(eye) < 25; // perto demais: sempre visível
                if (near) cell.occluded = false;
                state.mesh.visible = !near && cell.group.visible;
            });
            const autoClear = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate;
            renderer.autoClear = false;
            renderer.shadowMap.autoUpdate = false;
            renderer.render(scene, camera);
            renderer.autoClear = autoClear;
            renderer.shadowMap.autoUpdate = shadows;
        }
    };
})();
