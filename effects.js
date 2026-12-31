// Efeitos na tela de Configurações: liga/desliga ou intensidade (fica salvo no navegador).
const FX = (() => {
    // [grupo, itens]; tipo 'switch' = liga/desliga, 'range' = intensidade de 0% a 150%
    const GROUPS = [
        ['ILUMINAÇÃO', [['lights', 'Luzes e farol', 'range'], ['shadows', 'Suavidade das sombras', 'range'],
            ['ao', 'Ambient occlusion', 'range'], ['pbr', 'Texturas e roughness', 'switch']]],
        ['ÁGUA E REFLEXOS', [['reflect', 'Reflexo na água', 'switch'], ['refract', 'Refração da água', 'switch'],
            ['puddles', 'Poças na pista', 'switch']]],
        ['AMBIENTE', [['clouds', 'Nuvens', 'range'], ['fog', 'Névoa', 'range'],
            ['particles', 'Partículas', 'range'], ['scatter', 'Pedras e plantas', 'range']]],
        ['CÂMERA', [['blur', 'Motion blur', 'range']]]
    ];
    const KEY = 'corrida-efeitos-v2';
    const items = GROUPS.flatMap(group => group[1]);
    const state = {}, controls = [];
    const reset = () => items.forEach(([id]) => state[id] = 1);
    reset();
    try {
        Object.assign(state, JSON.parse(localStorage.getItem(KEY)) || {});
    } catch (error) { /* sem armazenamento: usa o padrão */ }

    const save = () => {
        try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (error) { /* ignora */ }
    };

    function element(tag, className, text) {
        const node = document.createElement(tag);
        node.className = className;
        if (text) node.textContent = text;
        return node;
    }

    function row(id, name, type) {
        const label = element('label', 'fx-row fx-' + type);
        const input = document.createElement('input');
        const value = element('output', 'fx-value');
        input.type = type === 'switch' ? 'checkbox' : 'range';
        if (type === 'range') Object.assign(input, { min: 0, max: 150, step: 10 });
        const show = () => {
            if (type === 'switch') input.checked = state[id] > 0;
            else {
                input.value = Math.round(state[id] * 100);
                input.style.setProperty('--fill', input.value / 1.5 + '%');
                value.textContent = state[id] > 0 ? input.value + '%' : 'Desligado';
            }
        };
        input.oninput = () => {
            state[id] = type === 'switch' ? Number(input.checked) : input.value / 100;
            show();
            save();
        };
        label.append(element('span', 'fx-name', name));
        if (type === 'range') label.append(value);
        label.append(input);
        controls.push(show);
        show();
        return label;
    }

    function build() {
        const done = document.querySelector('.settings-panel .settings-done');
        if (!done) return;
        GROUPS.forEach(([title, list]) => {
            const section = element('div', 'settings-section fx-card');
            section.append(element('h3', '', title), ...list.map(item => row(...item)));
            done.before(section);
        });
        const buttons = element('div', 'fx-actions');
        const action = (text, apply) => {
            const button = element('button', 'home-secondary', text);
            button.type = 'button';
            button.onclick = () => {
                apply();
                controls.forEach(show => show());
                save();
            };
            buttons.append(button);
        };
        action('Restaurar padrão', reset);
        action('Desligar efeitos', () => items.forEach(([id]) => state[id] = 0));
        done.before(buttons);
    }

    if (document.readyState === 'complete') build();
    else addEventListener('DOMContentLoaded', build);

    return { on: id => state[id] > 0, value: id => state[id] };
})();
