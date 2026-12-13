import UNAUTHORIZED from '../errors/unauthorized.js';

// ACL list: Map<model, Map<methodName, Set<role>>>
export default function createAcl(config) {
    let list = new Map();

    function check(model, name, role) {
        if (!config.aclVerify) return;

        const method = list.get(model)?.get(name);
        if (!method) throw UNAUTHORIZED;
        if (method.has('$')) return;

        if (!role) throw UNAUTHORIZED;
        if (method.has('*')) return;
        if (!method.has(role)) throw UNAUTHORIZED;
    }

    function addAcls(acls) {
        if (!acls || typeof acls !== 'object') return;

        if (!Array.isArray(acls)) {
            const model = list.get(acls.model) || new Map();
            const method = model.get(acls.name) || new Set();

            method.add(acls.role);
            model.set(acls.name, method);
            list.set(acls.model, model);
            return;
        }

        if (typeof acls[0] !== 'object')
            return addAcls({ model: acls[0], name: acls[1], role: acls[2] });

        for (const acl of acls)
            addAcls(acl);
    }

    function addModel(model, acls) {
        for (const [name, roles] of acls) {
            for (const role of typeof roles == 'string' ? [roles] : roles)
                addAcls({ model, name, role });
        }
    }

    return {
        check,
        addAcls,
        addModel,
        clear: () => list.clear(),
        snapshot: () => copy(list),
        restore: snapshot => {
            list = copy(snapshot);
        },
    };
}

function copy(list = new Map()) {
    return new Map([...list].map(([model, methods]) =>
        [model, new Map([...methods].map(([name, roles]) => [name, new Set(roles)]))]));
}
