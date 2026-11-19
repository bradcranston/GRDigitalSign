// FileMaker OData Integration for Digital Sign
class FileMakerODataClient {
  constructor() {
    this.baseUrl = '';
    this.database = '';
    this.username = '';
    this.password = '';
    this.tableName = '';
    this.isConnected = false;
    this.token = null; // For Data API authentication
    this.useDataAPI = false; // Toggle between OData and Data API
    this.initializeEventListeners();
  }

  initializeEventListeners() {
    const connectBtn = document.getElementById('connectBtn');
    const refreshBtn = document.getElementById('refreshBtn');
    const apiToggle = document.getElementById('apiToggle');

    connectBtn.addEventListener('click', () => this.handleConnect());
    refreshBtn.addEventListener('click', () => this.fetchData());
    
    // Add API toggle listener if element exists
    if (apiToggle) {
      apiToggle.addEventListener('change', (e) => {
        this.useDataAPI = e.target.checked;
        this.showStatus(`Switched to ${this.useDataAPI ? 'Data API' : 'OData'}`, 'info');
      });
    }

    // Enable refresh button when connected
    this.onConnectionChange = (connected) => {
      refreshBtn.disabled = !connected;
    };
  }

  showStatus(message, type = 'info') {
    const statusElement = document.getElementById('statusMessage');
    statusElement.textContent = message;
    statusElement.className = `status-message ${type}`;
  }

  showLoading(show = true) {
    const spinner = document.getElementById('loadingSpinner');
    spinner.classList.toggle('hidden', !show);
  }

  updateRecordCount(count) {
    const recordCountElement = document.getElementById('recordCount');
    recordCountElement.textContent = `${count} record${count !== 1 ? 's' : ''}`;
  }

  async handleConnect() {
    // Get connection parameters from form
    this.baseUrl = document.getElementById('serverUrl').value.trim();
    this.database = document.getElementById('database').value.trim();
    this.username = document.getElementById('username').value.trim();
    this.password = document.getElementById('password').value.trim();
    this.tableName = document.getElementById('tableName').value.trim();

    // Validate inputs
    if (!this.baseUrl || !this.database || !this.username || !this.password || !this.tableName) {
      this.showStatus('Please fill in all connection fields.', 'error');
      return;
    }

    // Ensure URL format
    if (!this.baseUrl.startsWith('http://') && !this.baseUrl.startsWith('https://')) {
      this.baseUrl = 'https://' + this.baseUrl;
    }

    this.showStatus('Connecting to FileMaker...', 'info');
    this.showLoading(true);

    try {
      await this.testConnection();
      this.isConnected = true;
      this.onConnectionChange(true);
      this.showStatus('Connected successfully! Fetching data...', 'success');
      await this.fetchData();
    } catch (error) {
      this.isConnected = false;
      this.onConnectionChange(false);
      this.showStatus(`Connection failed: ${error.message}`, 'error');
      console.error('Connection error:', error);
    } finally {
      this.showLoading(false);
    }
  }

  async testConnection() {
    try {
      if (this.useDataAPI) {
        return await this.testDataAPIConnection();
      } else {
        return await this.testODataConnection();
      }
    } catch (error) {
      // If OData fails with CORS, suggest trying Data API
      if (error.message.includes('405') || error.message.includes('CORS')) {
        throw new Error(`CORS/405 Error - Try enabling "Use Data API" option. Original error: ${error.message}`);
      }
      throw error;
    }
  }

  async testODataConnection() {
    // Construct the OData metadata URL to test connection
    const metadataUrl = `${this.baseUrl}/fmi/odata/v4/${this.database}/$metadata`;
    
    const response = await fetch(metadataUrl, {
      method: 'GET',
      headers: {
        'Authorization': 'Basic ' + btoa(`${this.username}:${this.password}`),
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    return response;
  }

  async testDataAPIConnection() {
    // First, get an authentication token
    const authUrl = `${this.baseUrl}/fmi/data/vLatest/databases/${this.database}/sessions`;
    
    const response = await fetch(authUrl, {
      method: 'POST',
      headers: {
        'Authorization': 'Basic ' + btoa(`${this.username}:${this.password}`),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({})
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    this.token = data.response.token;
    return response;
  }

  async fetchData() {
    if (!this.isConnected) {
      this.showStatus('Please connect first.', 'error');
      return;
    }

    this.showLoading(true);
    this.showStatus('Fetching data...', 'info');

    try {
      let data;
      if (this.useDataAPI) {
        data = await this.fetchDataAPIData();
      } else {
        data = await this.fetchODataData();
      }
      
      this.displayData(data);
      this.updateRecordCount(data.length);
      this.showStatus(`Data loaded successfully! ${data.length} records found.`, 'success');
      
    } catch (error) {
      this.showStatus(`Failed to fetch data: ${error.message}`, 'error');
      console.error('Fetch error:', error);
      this.displayEmptyState('Error loading data');
    } finally {
      this.showLoading(false);
    }
  }

  async fetchODataData() {
    // Construct OData query URL
    const dataUrl = `${this.baseUrl}/fmi/odata/v4/${this.database}/${this.tableName}`;
    
    const response = await fetch(dataUrl, {
      method: 'GET',
      headers: {
        'Authorization': 'Basic ' + btoa(`${this.username}:${this.password}`),
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    return data.value || [];
  }

  async fetchDataAPIData() {
    // Use FileMaker Data API
    const dataUrl = `${this.baseUrl}/fmi/data/vLatest/databases/${this.database}/layouts/${this.tableName}/records`;
    
    const response = await fetch(dataUrl, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    
    // Transform Data API response to match OData format
    return (data.response.data || []).map(record => {
      const flatRecord = {};
      // Flatten the fieldData object
      Object.keys(record.fieldData).forEach(key => {
        flatRecord[key] = record.fieldData[key];
      });
      return flatRecord;
    });
  }

  displayData(records) {
    const tableContainer = document.getElementById('dataTable');
    
    if (!records || records.length === 0) {
      this.displayEmptyState('No records found');
      return;
    }

    // Get column names from the first record
    const columns = Object.keys(records[0]);
    
    // Create table HTML
    let tableHTML = `
      <table>
        <thead>
          <tr>
            ${columns.map(col => `<th>${this.formatColumnName(col)}</th>`).join('')}
          </tr>
        </thead>
        <tbody>
          ${records.map(record => `
            <tr>
              ${columns.map(col => `<td title="${this.escapeHtml(String(record[col] || ''))}">${this.formatCellValue(record[col])}</td>`).join('')}
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    tableContainer.innerHTML = tableHTML;
  }

  displayEmptyState(message = 'No data available') {
    const tableContainer = document.getElementById('dataTable');
    tableContainer.innerHTML = `
      <div class="empty-state">
        <h3>${message}</h3>
        <p>Connect to your FileMaker database and specify a table to view data.</p>
      </div>
    `;
  }

  formatColumnName(columnName) {
    // Convert camelCase or snake_case to readable format
    return columnName
      .replace(/([A-Z])/g, ' $1')
      .replace(/_/g, ' ')
      .replace(/^./, str => str.toUpperCase())
      .trim();
  }

  formatCellValue(value) {
    if (value === null || value === undefined) {
      return '<em>null</em>';
    }
    
    if (typeof value === 'boolean') {
      return value ? 'Yes' : 'No';
    }
    
    if (typeof value === 'number') {
      return value.toLocaleString();
    }
    
    if (typeof value === 'string') {
      // Check if it looks like a date
      const dateValue = new Date(value);
      if (!isNaN(dateValue.getTime()) && value.includes('T')) {
        return dateValue.toLocaleString();
      }
      
      // Truncate long strings
      const maxLength = 50;
      if (value.length > maxLength) {
        return this.escapeHtml(value.substring(0, maxLength)) + '...';
      }
      
      return this.escapeHtml(value);
    }
    
    return this.escapeHtml(String(value));
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}

// Initialize the FileMaker OData client when the page loads
document.addEventListener('DOMContentLoaded', () => {
  const client = new FileMakerODataClient();
  
  // Display initial empty state
  client.displayEmptyState('Connect to FileMaker to get started');
  
  console.log('FileMaker OData Client initialized');
});