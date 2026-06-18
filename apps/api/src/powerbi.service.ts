import { Injectable, InternalServerErrorException } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class PowerBIService {
  // Retrieve values from the .env file
  private readonly tenantId = process.env.AZURE_TENANT_ID || '';
  private readonly clientId = process.env.AZURE_CLIENT_ID || '';
  private readonly clientSecret = process.env.AZURE_CLIENT_SECRET || '';
  private readonly workspaceId = process.env.PBI_WORKSPACE_ID || '';
  private readonly reportId = process.env.PBI_REPORT_ID || '';

  // 1. Function to retrieve the Access Token from Azure AD
  async getAccessToken(): Promise<string> {
    const url = `https://login.microsoftonline.com/${this.tenantId}/oauth2/v2.0/token`;
    console.log('URL: ', url);
    console.log('Client ID: ', this.clientId);
    console.log('Client Secret: ', this.clientSecret);
    console.log('Tenant ID: ', this.tenantId);

    const params = new URLSearchParams();
    params.append('grant_type', 'client_credentials');
    params.append('client_id', this.clientId);
    params.append('client_secret', this.clientSecret);
    params.append('scope', 'https://analysis.windows.net/powerbi/api/.default');

    try {
      const response = await axios.post(url, params.toString(), {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      return response.data.access_token;
    } catch (error) {
      console.error('Error fetching access token:', error?.response?.data || error.message);
      throw new InternalServerErrorException('Failed to authenticate with Power BI');
    }
  }

  // 2. Function to fetch Embed Config (Token & URL) from Power BI
  async getEmbedConfig() {
    try {
      // 2.a) First, acquire the Access Token
      const accessToken = await this.getAccessToken();

      // 2.b) Fetch Power BI Report Details (for the Embed URL)
      const reportUrl = `https://api.powerbi.com/v1.0/myorg/groups/${this.workspaceId}/reports/${this.reportId}`;
      const reportResponse = await axios.get(reportUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const embedUrl = reportResponse.data.embedUrl;
      const datasetId = reportResponse.data.datasetId;

      // 2.c) Generate Embed Token using V2 Global endpoint (as per manager's doc)
      // Service Principal embed for customers → POST /myorg/GenerateToken
      const tokenUrl = `https://api.powerbi.com/v1.0/myorg/GenerateToken`;
      const tokenResponse = await axios.post(
        tokenUrl,
        {
          datasets: [{ id: datasetId }],
          reports: [{ id: this.reportId }],
        },
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );

      return {
        embedToken: tokenResponse.data.token,
        embedUrl: embedUrl,
        reportId: this.reportId,
      };
    } catch (error) {
      console.error('Error getting Embed Config:', error?.response?.data || error.message);
      throw new InternalServerErrorException('Failed to get Power BI Embed Info');
    }
  }
}
