const publicationService = require("../services/PublicationService");
const { sendError } = require("../lib/apiError");

const getPreview = async (req, res) => {
    try {
        res.status(200).json(await publicationService.getPublishPreview(req.user, req.params.id));
    } catch (err) {
        sendError(res, err, "Gagal mengambil pratinjau terbit");
    }
};

const publish = async (req, res) => {
    try {
        const { created, publication } = await publicationService.publish(req.user, req.params.id, req.body);
        res.status(created ? 201 : 200).json({ publication });
    } catch (err) {
        sendError(res, err, "Gagal menerbitkan soal");
    }
};

const listPublications = async (req, res) => {
    try {
        res.status(200).json(await publicationService.listPublications(req.user, req.params.id));
    } catch (err) {
        sendError(res, err, "Gagal mengambil riwayat publikasi");
    }
};

module.exports = { getPreview, publish, listPublications };
