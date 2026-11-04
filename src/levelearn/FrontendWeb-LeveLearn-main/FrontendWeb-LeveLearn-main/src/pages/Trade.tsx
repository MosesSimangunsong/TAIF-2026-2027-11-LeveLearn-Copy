import DataTable from 'datatables.net-react';
import DT from 'datatables.net-dt';
import { useEffect, useState } from 'react';
import api from '../api/api';
import PlaceholderImg from '../images/placeholder-image.png';
import { supabase } from '../api/supabase';
import { TradeDto } from '../dto/TradeDto';
import Swal from 'sweetalert2';

DataTable.use(DT);

const Trade: React.FC = () => {
  const [data, setData] = useState<TradeDto[]>([]);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isEdit, setIsEdit] = useState<boolean>(false);

  // --- Form States ---
  const [tradeId, setTradeId] = useState<number | null>(null);
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [category, setCategory] = useState<string>('AVATAR'); 
  const [badgeType, setBadgeType] = useState<string>('BEGINNER'); // Field Badge Type
  const [priceInPoints, setPriceInPoints] = useState<number>(0);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const selectStyle = `
    .custom-select { appearance: none; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%236B7280'%3E%3Cpath d='M8 10l4 4 4-4'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 8px center; background-size: 30px; padding-right: 28px; }
    .swal2-container { z-index: 10000; }
  `;

  const fetchData = async () => {
    try {
      const response = await api.get<TradeDto[]>('/trade');
      const result = Array.isArray(response.data) ? response.data : (response.data as any).data;
      setData(result || []);
    } catch (err) {
      console.error('Error fetching trade:', err);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleClearForm = () => {
    setTradeId(null);
    setTitle('');
    setDescription('');
    setCategory('AVATAR');
    setBadgeType('BEGINNER');
    setPriceInPoints(0);
    setImageFile(null);
    setImagePreview(null);
    setIsModalOpen(false);
    setIsEdit(false);
  };

  const handleEditModal = (trade: TradeDto) => {
    setTradeId(trade.id);
    setTitle(trade.title);
    setDescription(trade.description);
    setCategory(trade.category);
    setPriceInPoints(trade.priceInPoints);
    // Jika Reward, ambil badgeType lama, jika bukan set default BEGINNER
    setBadgeType(trade.requiredBadgeType || 'BEGINNER');
    setImagePreview(trade.image);
    setIsEdit(true);
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!title || !description || priceInPoints < 0) {
      Swal.fire('Warning', 'Lengkapi semua field wajib', 'warning');
      return;
    }

    Swal.fire({ title: 'Processing...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    try {
      let finalImageUrl = imagePreview;

      if (imageFile) {
        const fileName = `${Date.now()}-${imageFile.name}`;
        const filePath = `trade/${fileName}`;
        const { error: uploadError } = await supabase.storage.from('finalproject').upload(filePath, imageFile);
        if (uploadError) throw uploadError;

        const { data: urlData } = supabase.storage.from('finalproject').getPublicUrl(filePath);
        finalImageUrl = urlData.publicUrl;
      }

      const payload = {
        title,
        description,
        category,
        priceInPoints: Number(priceInPoints),
        // CRITICAL: Hanya kirim badgeType jika kategorinya REWARD
        requiredBadgeType: category === 'REWARD' ? badgeType : null,
        image: finalImageUrl
      };

      if (isEdit && tradeId) {
        await api.put(`/trade/${tradeId}`, payload);
        Swal.fire({ icon: 'success', title: 'Berhasil Diperbarui', timer: 1500, showConfirmButton: false });
      } else {
        await api.post('/trade', payload);
        Swal.fire({ icon: 'success', title: 'Berhasil Ditambahkan', timer: 1500, showConfirmButton: false });
      }

      handleClearForm();
      fetchData();
    } catch (err: any) {
      Swal.fire('Error', err.message || 'Gagal menyimpan data', 'error');
    }
  };

  const handleDelete = async (id: number) => {
    const result = await Swal.fire({
      title: 'Hapus item?',
      text: "Data permanen akan hilang!",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      confirmButtonText: 'Ya, Hapus'
    });

    if (result.isConfirmed) {
      try {
        await api.delete(`/trade/${id}`);
        Swal.fire('Deleted!', 'Item berhasil dihapus.', 'success');
        fetchData();
      } catch (err) {
        Swal.fire('Error', 'Gagal menghapus', 'error');
      }
    }
  };

  const columns = [
    { data: 'title', title: 'Title' },
    { data: 'category', title: 'Category', render: (cat: string) => `<span class="font-bold">${cat}</span>` },
    { data: 'priceInPoints', title: 'Price (Pts)' },
    { data: 'requiredBadgeType', title: 'Badge Type', render: (d: any) => d ? `<span class="badge bg-blue-100 text-blue-800 p-1 rounded text-xs">${d}</span>` : '-' },
    {
      data: null,
      title: 'Actions',
      orderable: false,
      createdCell: (cell: HTMLTableCellElement, _: any, row: TradeDto) => {
        cell.innerHTML = '';
        const container = document.createElement('div');
        container.className = 'flex space-x-2';

        const btnEdit = document.createElement('button');
        btnEdit.className = 'px-3 py-1 bg-yellow-500 text-white rounded text-sm';
        btnEdit.innerText = 'Edit';
        btnEdit.onclick = () => handleEditModal(row);

        const btnDel = document.createElement('button');
        btnDel.className = 'px-3 py-1 bg-red-500 text-white rounded text-sm';
        btnDel.innerText = 'Delete';
        btnDel.onclick = () => handleDelete(row.id);

        container.append(btnEdit, btnDel);
        cell.appendChild(container);
      },
    },
  ];

  return (
    <div className="p-4">
      <style>{selectStyle}</style>
      <div className="pb-6 text-2xl font-bold text-black dark:text-white">Management Trade Center</div>
      
      <div className="rounded-sm border border-stroke bg-white px-5 py-6 shadow-default dark:border-strokedark dark:bg-boxdark sm:px-7.5">
        <div className="flex justify-between items-center mb-6">
            <h1 className="text-lg font-medium">Daftar Item (Avatar, Frame, Reward)</h1>
            <button 
              onClick={() => { setIsEdit(false); setIsModalOpen(true); }} 
              className="px-5 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
            >
              + Tambah Item Baru
            </button>
        </div>
        
        <div className="max-w-full overflow-x-auto">
          <DataTable 
            data={data} 
            columns={columns} 
            className="display nowrap w-full cell-border" 
            options={{ order: [[1, 'asc']] }} 
          />
        </div>

        {isModalOpen && (
          <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-60 z-[9999] p-4">
            <div className="bg-white dark:bg-boxdark w-full max-w-2xl rounded-xl shadow-2xl overflow-y-auto max-h-[90vh]">
              <div className="p-6 border-b border-stroke flex justify-between items-center">
                <h3 className="text-xl font-bold">{isEdit ? '✏️ Edit Item' : '🎁 Tambah Item Baru'}</h3>
                <button onClick={handleClearForm} className="text-gray-500 hover:text-black">✕</button>
              </div>
              
              <div className="p-6 space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block mb-2 text-sm font-semibold">Nama Item</label>
                    <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Contoh: Voucher Belajar" />
                  </div>
                  <div>
                    <label className="block mb-2 text-sm font-semibold">Harga (Poin)</label>
                    <input type="number" value={priceInPoints} onChange={(e) => setPriceInPoints(Number(e.target.value))} className="w-full p-3 border rounded-lg outline-none" />
                  </div>
                </div>

                <div>
                  <label className="block mb-2 text-sm font-semibold">Kategori</label>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="custom-select w-full p-3 border rounded-lg outline-none">
                    <option value="AVATAR">AVATAR (Shop - Poin Saja)</option>
                    <option value="FRAME">FRAME (Shop - Poin Saja)</option>
                    <option value="REWARD">REWARD (Poin + Lencana)</option>
                  </select>
                </div>

                {/* --- FIELD DINAMIS UNTUK BADGE TYPE --- */}
                {category === 'REWARD' && (
                  <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <label className="block mb-2 text-sm font-bold text-blue-800">Tipe Lencana Yang Dibutuhkan</label>
                    <select 
                        value={badgeType} 
                        onChange={(e) => setBadgeType(e.target.value)} 
                        className="custom-select w-full p-3 border border-blue-300 rounded-lg outline-none bg-white"
                    >
                      <option value="BEGINNER">Lencana BEGINNER</option>
                      <option value="INTERMEDIATE">Lencana INTERMEDIATE</option>
                      <option value="ADVANCE">Lencana ADVANCE</option>
                    </select>
                    <p className="mt-2 text-xs text-blue-600">* User harus memiliki lencana tipe ini untuk menukar reward.</p>
                  </div>
                )}

                <div>
                  <label className="block mb-2 text-sm font-semibold">Deskripsi</label>
                  <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full p-3 border rounded-lg outline-none" placeholder="Berikan info detail mengenai item ini..." />
                </div>

                <div>
                  <label className="block mb-2 text-sm font-semibold">Gambar Item</label>
                  <input type="file" onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setImageFile(file);
                      setImagePreview(URL.createObjectURL(file));
                    }
                  }} className="w-full mb-3 text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100" accept="image/*" />
                  <div className="h-52 w-full border-2 border-dashed flex items-center justify-center rounded-xl bg-gray-50 overflow-hidden">
                    <img src={imagePreview || PlaceholderImg} className="h-full w-full object-contain p-2" alt="Preview" />
                  </div>
                </div>

                <div className="flex justify-end space-x-3 pt-6 border-t">
                  <button onClick={handleClearForm} className="px-6 py-2.5 bg-gray-200 rounded-lg font-medium">Batal</button>
                  <button onClick={handleSave} className="px-8 py-2.5 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 shadow-lg">
                    {isEdit ? 'Update Data' : 'Simpan Data'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Trade;