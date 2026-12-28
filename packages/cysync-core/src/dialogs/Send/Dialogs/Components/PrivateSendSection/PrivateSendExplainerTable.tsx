import {
  DoubleArrow,
  GoldExternalLink,
  LangDisplay,
  ShieldCheck,
} from '@cypherock/cysync-ui';
import React from 'react';
import styled from 'styled-components';

import { constants } from '~/constants';

interface ExplainerText {
  subtitle: string;
  publicLabel: string;
  privateLabel: string;
  rows: { label: string; public: string; private: string }[];
  learnMore: string;
}

const Subtitle = styled.p`
  margin: 0;
  font-family: Poppins, sans-serif;
  font-weight: 400;
  font-size: 14px;
  line-height: 21px;
  letter-spacing: 0%;
  text-align: center;
  color: #8b8682;
`;

const TableWrap = styled.div`
  box-sizing: border-box;
  width: 100%;
  border: 1px solid #3c3937;
  border-radius: 8px;
  overflow: hidden;
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;

  tbody tr {
    border-top: 1px solid #3c3937;
  }
`;

const HeadCell = styled.th`
  padding: 12px 0 12px 16px;
  text-align: left;
  vertical-align: middle;
  font-family: Poppins, sans-serif;
  font-weight: 500;
  font-size: 13px;
  line-height: 20px;
  color: #ffffff;
  background: #27221d;

  &:last-child {
    padding-right: 16px;
  }
`;

const HeadBlank = styled.td`
  background: #27221d;
`;

const HeadContent = styled.span`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const LabelCell = styled.th`
  padding: 12px 0 12px 16px;
  text-align: left;
  vertical-align: top;
  font-family: Poppins, sans-serif;
  font-weight: 400;
  font-size: 12px;
  line-height: 18px;
  color: #8b8682;
`;

const ValueCell = styled.td`
  padding: 12px 0 12px 16px;
  text-align: left;
  vertical-align: top;
  font-family: Poppins, sans-serif;
  font-weight: 400;
  font-size: 12px;
  line-height: 18px;
  color: #d6cec6;

  &:last-child {
    padding-right: 16px;
  }
`;

const LinkRow = styled.div`
  display: flex;
  justify-content: center;
`;

const LearnMoreLink = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-family: Poppins, sans-serif;
  font-weight: 500;
  font-size: 13px;
  line-height: 20px;
  color: #e9b873;
  text-decoration: none;
`;

export const PrivateSendExplainerTable: React.FC<{ text: ExplainerText }> = ({
  text,
}) => (
  <>
    <Subtitle>
      <LangDisplay text={text.subtitle} />
    </Subtitle>
    <TableWrap>
      <Table>
        <colgroup>
          <col style={{ width: '24%' }} />
          <col style={{ width: '36.5%' }} />
          <col style={{ width: '39.5%' }} />
        </colgroup>
        <thead>
          <tr>
            <HeadBlank />
            <HeadCell scope="col">
              <HeadContent>
                <DoubleArrow width={16} height={15} />
                <LangDisplay text={text.publicLabel} />
              </HeadContent>
            </HeadCell>
            <HeadCell scope="col">
              <HeadContent>
                <ShieldCheck width={16} height={16} />
                <LangDisplay text={text.privateLabel} />
              </HeadContent>
            </HeadCell>
          </tr>
        </thead>
        <tbody>
          {text.rows.map(row => (
            <tr key={row.label}>
              <LabelCell scope="row">
                <LangDisplay text={row.label} />
              </LabelCell>
              <ValueCell>
                <LangDisplay text={row.public} />
              </ValueCell>
              <ValueCell>
                <LangDisplay text={row.private} />
              </ValueCell>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableWrap>
    <LinkRow>
      <LearnMoreLink
        href={constants.privateSendLearnMoreLink}
        target="_blank"
        rel="noreferrer"
      >
        <LangDisplay text={text.learnMore} />
        <GoldExternalLink width={14} height={14} />
      </LearnMoreLink>
    </LinkRow>
  </>
);
