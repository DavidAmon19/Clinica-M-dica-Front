const API_BASE = 'http://45.178.111.89:3000/api';
let currentPage = 1;
let currentSearch = '';
let procedures = { especialidades: [], medicos: [], locais: [] };
let selectedAgendamento = null;

document.addEventListener('DOMContentLoaded', function () {
    initializeDates();
    loadProcedures();
    loadMetrics();
    loadConfirmations();
});

function initializeDates() {
    const today = new Date();
    document.getElementById('dataFiltro').value = today.toISOString().split('T')[0];
}

async function loadProcedures() {
    try {
        const response = await fetch(`${API_BASE}/dashboard/procedures`);
        const result = await response.json();

        if (result.success) {
            procedures = result.data;
            populateSelects();
        }
    } catch (error) {
        console.error('Erro ao carregar procedimentos:', error);
    }
}

function populateSelects() {
    const procedimentoSelect = document.getElementById('procedimentoFiltro');

    procedimentoSelect.innerHTML = '<option value="">Todos</option>';

    procedures.especialidades.forEach(esp => {
        const option = document.createElement('option');
        option.value = esp.codigo;
        option.textContent = esp.nome;
        procedimentoSelect.appendChild(option);
    });
}

async function loadMetrics() {
    try {
        const params = getFilterParams();
        const response = await fetch(`${API_BASE}/dashboard/metrics?${params}`);
        const result = await response.json();

        if (result.success) {
            updateMetrics(result.data.metricas_gerais);
            updateDailyStats(result.data.estatisticas_diarias);
            loadCharts();
        } else {
            throw new Error(result.error || 'Erro ao carregar métricas');
        }
    } catch (error) {
        console.error('Erro ao carregar métricas:', error);
        showError('Erro ao carregar métricas: ' + error.message);
    }
}

async function loadCharts() {
    try {
        const params = getFilterParams();
        const response = await fetch(`${API_BASE}/dashboard/charts?tipo=especialidade&${params}`);
        const result = await response.json();

        if (result.success) {
            updateBarChart(result.data.chart_data);
        }
    } catch (error) {
        console.error('Erro ao carregar gráficos:', error);
    }
}

async function loadConfirmations(page = 1) {
    showLoading(true);
    hideError();

    try {
        const params = getFilterParams();
        const searchParam = currentSearch ? `&search=${encodeURIComponent(currentSearch)}` : '';
        const response = await fetch(`${API_BASE}/dashboard/confirmations?${params}&page=${page}&limit=10${searchParam}`);
        const result = await response.json();

        if (result.success) {
            updateConfirmationsTable(result.data.confirmations);
            updatePagination(result.data.pagination);
            currentPage = page;
        } else {
            throw new Error(result.error || 'Erro ao carregar confirmações');
        }
    } catch (error) {
        showError('Erro ao carregar confirmações: ' + error.message);
    } finally {
        showLoading(false);
    }
}

function getFilterParams() {
    const dataFiltro = document.getElementById('dataFiltro').value;
    const procedimentoFiltro = document.getElementById('procedimentoFiltro').value;
    const statusFiltro = document.getElementById('statusFiltro').value;

    const params = new URLSearchParams();

    if (dataFiltro) {
        params.append('data_inicio', dataFiltro);
        params.append('data_fim', dataFiltro);
    } else {
        const hoje = new Date().toISOString().split('T')[0];
        const seteDiasAtras = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        params.append('data_inicio', seteDiasAtras);
        params.append('data_fim', hoje);
    }

    if (procedimentoFiltro) params.append('especialidade', procedimentoFiltro);
    if (statusFiltro) params.append('status', statusFiltro);

    return params.toString();
}

function updateMetrics(metrics) {
    const mensagensElement = document.getElementById('mensagensEnviadas');
    const confirmadosElement = document.getElementById('confirmados');
    const canceladosElement = document.getElementById('cancelados');
    const totalElement = document.getElementById('totalProcedimentos');

    if (mensagensElement) mensagensElement.textContent = metrics.mensagens_enviadas.toLocaleString();
    if (confirmadosElement) confirmadosElement.textContent = metrics.confirmados.toLocaleString();
    if (canceladosElement) canceladosElement.textContent = metrics.cancelados.toLocaleString();
    if (totalElement) totalElement.textContent = metrics.total_agendamentos.toLocaleString();

    updatePieChart(metrics);
}

function updateDailyStats(dailyStats) {
    const dailyStatsContainer = document.getElementById('dailyStats');

    if (!dailyStatsContainer) {
        console.warn('Elemento dailyStats não encontrado');
        return;
    }

    if (!dailyStats || dailyStats.length === 0) {
        dailyStatsContainer.innerHTML = '<div class="loading">Selecione um período para ver as estatísticas diárias</div>';
        return;
    }

    dailyStatsContainer.innerHTML = dailyStats.map(day => `
        <div class="daily-stat">
            <div class="daily-stat-day">${day.dia_semana}</div>
            <div class="daily-stat-number">${day.enviadas}</div>
            <div class="daily-stat-label">enviadas</div>
            <div style="font-size: 0.7rem; color: #4a5568; margin-top: 5px;">
                ${day.data_formatada}
            </div>
            <div style="font-size: 0.7rem; color: #34a853; margin-top: 2px;">
                ${day.confirmadas} confirmadas
            </div>
        </div>
    `).join('');
}

function updatePieChart(metrics) {
    const total = metrics.confirmados + metrics.cancelados + metrics.pendentes;
    if (total === 0) return;

    const confirmadosPercent = (metrics.confirmados / total) * 360;
    const canceladosPercent = (metrics.cancelados / total) * 360;

    const pieChart = document.getElementById('pieChart');
    if (pieChart) {
        pieChart.style.background = `conic-gradient(
            #34a853 0deg ${confirmadosPercent}deg,
            #ea4335 ${confirmadosPercent}deg ${confirmadosPercent + canceladosPercent}deg,
            #4285f4 ${confirmadosPercent + canceladosPercent}deg 360deg
        )`;
    }
}

function updateBarChart(chartData) {
    const barChart = document.getElementById('barChart');

    if (!chartData || chartData.length === 0) {
        barChart.innerHTML = '<div style="text-align: center; color: #718096;">Nenhum dado encontrado</div>';
        return;
    }

    const sortedData = [...chartData].sort((a, b) => b.total - a.total);
    const maxValue = Math.max(...sortedData.map(item => item.total));


    barChart.innerHTML = chartData.slice(0, 4).map(item => {
        const height = Math.max((item.total / maxValue) * 100, 10);
        const shortName = item.especialidade.length > 12 ?
            item.especialidade.substring(0, 12) + '...' :
            item.especialidade;

        return `
        <div class="bar" style="height: ${height}%; position: relative;" title="${item.especialidade} - ${item.total} agendamentos">
            <div class="bar-value" style="position: absolute; top: -20px; left: 50%; transform: translateX(-50%); font-size: 0.7rem; font-weight: bold; color: #2d3748;">
                ${item.total}
            </div>
            <div class="bar-label">${shortName}</div>
        </div>
    `;
    }).join('');
}

function updateConfirmationsTable(confirmations) {
    const tbody = document.getElementById('confirmationsTable');

    if (confirmations.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" style="text-align: center; padding: 40px; color: #718096;">
                    Nenhuma confirmação encontrada
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = confirmations.map(conf => `
        <tr>
            <td>${conf.paciente}</td>
            <td>${conf.especialidade}</td>
            <td>${new Date(conf.data).toLocaleDateString('pt-BR')}</td>
            <td>${conf.hora}</td>
            <td><span class="status-badge status-${conf.status_texto.toLowerCase().replace(' ', '')}">${conf.status_texto}</span></td>
            <td>${conf.telefone}</td>
            <td>
                <button class="btn btn-primary" onclick="abrirModalReenvio('${conf.codigo}', '${conf.paciente}', '${conf.telefone}', '${conf.data}', '${conf.hora}', '${conf.especialidade}')">
                    Reenviar
                </button>
            </td>
        </tr>
    `).join('');
}

function updatePagination(pagination) {
    const paginationDiv = document.getElementById('pagination');

    if (pagination.total_pages <= 1) {
        paginationDiv.innerHTML = '';
        return;
    }

    let paginationHTML = '';

    if (pagination.has_prev) {
        paginationHTML += `<button onclick="loadConfirmations(${pagination.current_page - 1})">‹</button>`;
    }

    const startPage = Math.max(1, pagination.current_page - 2);
    const endPage = Math.min(pagination.total_pages, pagination.current_page + 2);

    for (let i = startPage; i <= endPage; i++) {
        const activeClass = i === pagination.current_page ? 'active' : '';
        paginationHTML += `<button class="${activeClass}" onclick="loadConfirmations(${i})">${i}</button>`;
    }

    if (pagination.has_next) {
        paginationHTML += `<button onclick="loadConfirmations(${pagination.current_page + 1})">›</button>`;
    }

    paginationDiv.innerHTML = paginationHTML;
}

function searchConfirmations() {
    const searchBox = document.getElementById('searchBox');
    currentSearch = searchBox.value;
    currentPage = 1;
    loadConfirmations(1);
}

function abrirModalReenvio(codigo, paciente, telefone, data, hora, especialidade) {
    selectedAgendamento = {
        codigo: codigo,
        paciente: paciente,
        telefone: telefone,
        data: data,
        hora: hora,
        especialidade: especialidade
    };

    document.getElementById('modalPaciente').textContent = paciente;
    document.getElementById('modalTelefone').textContent = telefone;
    document.getElementById('modalAgendamento').textContent = `${new Date(data).toLocaleDateString('pt-BR')} às ${hora} - ${especialidade}`;

    document.getElementById('reenviarModal').classList.add('show');
}

function closeModal() {
    document.getElementById('reenviarModal').classList.remove('show');
    selectedAgendamento = null;
}

async function confirmarReenvio() {
    if (!selectedAgendamento) return;

    try {
        const resetResponse = await fetch(`${API_BASE}/dashboard/reset-status`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                codigo: selectedAgendamento.codigo
            })
        });

        const result = await resetResponse.json();

        if (result.success) {
            const alertMessage = `Status resetado com sucesso!\n\nDetalhes:\n• Status anterior: ${result.dados.status_anterior}\n• Status atual: ${result.dados.status_atual}\n• Observação: ${result.dados.observacao || 'Reenvio habilitado'}\n\nA mensagem será reenviada no próximo ciclo do sistema.`;
            alert(alertMessage);
            closeModal();
            loadConfirmations(currentPage);
            loadMetrics();
        } else {
            throw new Error(result.error || 'Erro ao resetar status');
        }
    } catch (error) {
        alert('Erro ao resetar status: ' + error.message);
    }
}

function showLoading(show) {
    const loading = document.getElementById('loading');
    if (loading) {
        loading.classList.toggle('show', show);
    }
}

function showError(message) {
    const errorDiv = document.getElementById('errorMessage');
    if (errorDiv) {
        errorDiv.textContent = message;
        errorDiv.classList.add('show');
    }
}

function hideError() {
    const errorDiv = document.getElementById('errorMessage');
    if (errorDiv) {
        errorDiv.classList.remove('show');
    }
}

function aplicarFiltros() {
    loadMetrics();
    loadConfirmations(1);
}

window.onclick = function (event) {
    const modal = document.getElementById('reenviarModal');
    if (event.target === modal) {
        closeModal();
    }
}

setInterval(() => {
    loadMetrics();
    loadConfirmations(currentPage);
}, 5 * 60 * 1000);